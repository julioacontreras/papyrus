import { toPublicUser } from '../models/user.model.js'
import type {
  AuthResult,
  LoginInput,
  PublicUser,
  RegisterInput,
  TokenPair,
} from '../models/user.model.js'
import { refreshTokenRepository } from '../repositories/refresh-token.repository.js'
import { userRepository } from '../repositories/user.repository.js'
import type { SubscriptionTier } from '../shared/constants.js'
import { AppError } from '../shared/errors/AppError.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
  verifyAccessToken,
} from '../utils/tokens.js'

/**
 * The service's public behaviour. The HTTP layer's whole job is to move these
 * results into cookies and status codes — it holds no auth logic of its own,
 * so a second consumer (a worker, a CLI) gets the same guarantees for free.
 */

/** A hash of a dummy password, used to keep login timing flat. Computed lazily once. */
let decoyHash: Promise<string> | null = null
function getDecoyHash(): Promise<string> {
  decoyHash ??= hashPassword('papyrus-timing-equalizer-not-a-real-password')
  return decoyHash
}

async function issueTokenPair(user: PublicUser, familyId?: string): Promise<TokenPair> {
  const access = await signAccessToken({ sub: user.id, email: user.email })
  const refreshToken = generateRefreshToken()
  const refreshTokenExpiresAt = refreshTokenExpiry()

  await refreshTokenRepository.issue({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiresAt,
    ...(familyId ? { familyId } : {}),
  })

  return {
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken,
    refreshTokenExpiresAt,
  }
}

export const authService = {
  async register(input: RegisterInput): Promise<AuthResult> {
    if (await userRepository.existsByEmail(input.email)) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with that email already exists')
    }

    const passwordHash = await hashPassword(input.password)

    let created
    try {
      created = await userRepository.create({ email: input.email, passwordHash })
    } catch (error) {
      // The check above is not atomic; the unique index is the real guard, and
      // two simultaneous registrations must not surface as a 500.
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'EMAIL_TAKEN', 'An account with that email already exists')
      }
      throw error
    }

    const user = toPublicUser(created)
    return { user, tokens: await issueTokenPair(user) }
  },

  async login(input: LoginInput): Promise<AuthResult> {
    const found = await userRepository.findByEmailWithHash(input.email)

    // Verify against a decoy when the account is missing, so that "no such
    // user" and "wrong password" take the same time. Without this, response
    // latency enumerates the user table.
    if (found === null) {
      await verifyPassword(await getDecoyHash(), input.password)
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    }

    if (!(await verifyPassword(found.passwordHash, input.password))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    }

    const user = toPublicUser(found)
    return { user, tokens: await issueTokenPair(user) }
  },

  /**
   * Rotation. The presented token is consumed whatever the outcome, so it can
   * never be spent twice; only the 'ok' branch mints a successor.
   */
  async refresh(refreshToken: string): Promise<AuthResult> {
    const outcome = await refreshTokenRepository.consume(hashRefreshToken(refreshToken))

    if (outcome.status === 'invalid') {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired session')
    }

    if (outcome.status === 'reuse_detected') {
      // The family is already revoked by `consume`. Surfacing a distinct code
      // lets the error middleware log it as a security event rather than
      // routine churn.
      throw new AppError(
        401,
        'TOKEN_REUSE_DETECTED',
        'Session revoked because a token was reused. Please sign in again.',
      )
    }

    const found = await userRepository.findById(outcome.userId)
    if (found === null) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired session')
    }

    const user = toPublicUser(found)
    return { user, tokens: await issueTokenPair(user, outcome.familyId) }
  },

  /** Idempotent: an unknown or already-revoked token is still a successful logout. */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return
    await refreshTokenRepository.revokeFamilyByTokenHash(hashRefreshToken(refreshToken))
  },

  async logoutEverywhere(userId: string): Promise<number> {
    return refreshTokenRepository.revokeAllForUser(userId)
  },

  /**
   * Used by requireAuth: verifies the signature *and* confirms the user still
   * exists. A JWT for a deleted account stays cryptographically valid until
   * it expires, so the signature alone is not enough.
   */
  async authenticate(accessToken: string): Promise<PublicUser | null> {
    const claims = await verifyAccessToken(accessToken)
    if (claims === null) return null

    const user = await userRepository.findById(claims.sub)
    return user === null ? null : toPublicUser(user)
  },

  /**
   * Called by billing when Stripe confirms or ends a subscription — never from
   * a request handler acting on client input. The tier here is a cache of what
   * the Subscription record says; nothing else may promote a user to PRO.
   */
  async setSubscriptionTier(userId: string, tier: SubscriptionTier): Promise<PublicUser> {
    try {
      const updated = await userRepository.setTier(userId, tier)
      return toPublicUser(updated)
    } catch (error) {
      // P2025: update on a row that does not exist. An unknown userId is the
      // caller's mistake, not a server fault.
      if (isRecordNotFound(error)) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found')
      }
      throw error
    }
  },

  async getUser(userId: string): Promise<PublicUser> {
    const user = await userRepository.findById(userId)
    if (user === null) throw new AppError(404, 'USER_NOT_FOUND', 'User not found')
    return toPublicUser(user)
  },
}

function isRecordNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2025'
  )
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  )
}
