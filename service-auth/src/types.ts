/**
 * The package's vocabulary. Note there is no type here that carries
 * `passwordHash` — the mapper below is the only way a User leaves this
 * package, so leaking a hash into a JSON response is not possible by
 * construction rather than by review.
 */

/**
 * SQLite has no enums in Prisma, so the column is a String and this union is
 * where the constraint actually lives. Everything that writes the column goes
 * through a value of this type; everything that reads it goes through
 * `parseSubscriptionTier`, so an unexpected string can never propagate as a
 * silently-trusted tier.
 */
export const SUBSCRIPTION_TIERS = ['FREE', 'PRO'] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number]

export function isSubscriptionTier(value: unknown): value is SubscriptionTier {
  return typeof value === 'string' && (SUBSCRIPTION_TIERS as readonly string[]).includes(value)
}

/**
 * Fails closed. A row holding an unrecognised tier — a bad migration, a manual
 * edit, a future value written by a newer deploy — reads as FREE rather than
 * as access.
 */
export function parseSubscriptionTier(value: unknown): SubscriptionTier {
  return isSubscriptionTier(value) ? value : 'FREE'
}

export interface PublicUser {
  id: string
  email: string
  createdAt: Date
  typeSubscription: SubscriptionTier
}

/** Raw values the HTTP layer puts into cookies. Never persisted as-is. */
export interface TokenPair {
  accessToken: string
  /** Opaque random string. Only its SHA-256 hash reaches the database. */
  refreshToken: string
  accessTokenExpiresAt: Date
  refreshTokenExpiresAt: Date
}

export interface AuthResult {
  user: PublicUser
  tokens: TokenPair
}

export interface AccessTokenClaims {
  /** User id. */
  sub: string
  email: string
}

export interface RegisterInput {
  email: string
  password: string
}

export type LoginInput = RegisterInput

export function toPublicUser(user: {
  id: string
  email: string
  createdAt: Date
  typeSubscription: string
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
    typeSubscription: parseSubscriptionTier(user.typeSubscription),
  }
}
