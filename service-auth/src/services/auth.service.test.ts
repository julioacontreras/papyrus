import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../repositories/user.repository.js', () => ({
  userRepository: {
    create: vi.fn(),
    existsByEmail: vi.fn(),
    findByEmailWithHash: vi.fn(),
    findById: vi.fn(),
    setTier: vi.fn(),
  },
}))

vi.mock('../repositories/refresh-token.repository.js', () => ({
  refreshTokenRepository: {
    issue: vi.fn(),
    consume: vi.fn(),
    revokeFamilyByTokenHash: vi.fn(),
    revokeAllForUser: vi.fn(),
  },
}))

import { refreshTokenRepository } from '../repositories/refresh-token.repository.js'
import { userRepository } from '../repositories/user.repository.js'
import { AppError } from '../shared/errors/AppError.js'
import { hashPassword } from '../utils/password.js'
import { hashRefreshToken, signAccessToken } from '../utils/tokens.js'
import { authService } from './auth.service.js'

const row = {
  id: 'u1',
  email: 'a@b.com',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  typeSubscription: 'FREE',
}

// argon2 is deliberately slow; hash once and share across the login tests.
let passwordHash: string
beforeAll(async () => {
  passwordHash = await hashPassword('a-long-enough-password')
})

beforeEach(() => {
  vi.mocked(userRepository.create).mockReset()
  vi.mocked(userRepository.existsByEmail).mockReset()
  vi.mocked(userRepository.findByEmailWithHash).mockReset()
  vi.mocked(userRepository.findById).mockReset()
  vi.mocked(userRepository.setTier).mockReset()
  vi.mocked(refreshTokenRepository.issue).mockReset()
  vi.mocked(refreshTokenRepository.consume).mockReset()
  vi.mocked(refreshTokenRepository.revokeFamilyByTokenHash).mockReset()
  vi.mocked(refreshTokenRepository.revokeAllForUser).mockReset()
  vi.mocked(refreshTokenRepository.issue).mockResolvedValue({} as never)
})

function expectAppError(promise: Promise<unknown>, code: string) {
  return promise.then(
    () => {
      throw new Error(`expected AppError ${code}, but the call succeeded`)
    },
    (error: unknown) => {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe(code)
    },
  )
}

describe('register', () => {
  it('rejects an email that is already taken', async () => {
    vi.mocked(userRepository.existsByEmail).mockResolvedValue(true)

    await expectAppError(
      authService.register({ email: 'a@b.com', password: 'a-long-enough-password' }),
      'EMAIL_TAKEN',
    )
    expect(userRepository.create).not.toHaveBeenCalled()
  })

  it('maps a unique-violation race to EMAIL_TAKEN instead of a 500', async () => {
    vi.mocked(userRepository.existsByEmail).mockResolvedValue(false)
    vi.mocked(userRepository.create).mockRejectedValue({ code: 'P2002' })

    await expectAppError(
      authService.register({ email: 'a@b.com', password: 'a-long-enough-password' }),
      'EMAIL_TAKEN',
    )
  })

  it('rethrows unrelated create failures untouched', async () => {
    vi.mocked(userRepository.existsByEmail).mockResolvedValue(false)
    const boom = new Error('disk full')
    vi.mocked(userRepository.create).mockRejectedValue(boom)

    await expect(
      authService.register({ email: 'a@b.com', password: 'a-long-enough-password' }),
    ).rejects.toBe(boom)
  })

  it('creates the user and issues a token pair whose hash reaches the repository', async () => {
    vi.mocked(userRepository.existsByEmail).mockResolvedValue(false)
    vi.mocked(userRepository.create).mockResolvedValue(row)

    const result = await authService.register({
      email: 'a@b.com',
      password: 'a-long-enough-password',
    })

    expect(result.user).toEqual({ ...row, typeSubscription: 'FREE' })
    expect(result.user).not.toHaveProperty('passwordHash')
    expect(result.tokens.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/)

    const issued = vi.mocked(refreshTokenRepository.issue).mock.calls[0]?.[0]
    expect(issued?.userId).toBe('u1')
    // The raw token never reaches storage — only its hash does.
    expect(issued?.tokenHash).toBe(hashRefreshToken(result.tokens.refreshToken))
    expect(issued?.familyId).toBeUndefined()
  })
})

describe('login', () => {
  it('fails with the same code when the email is unknown', async () => {
    vi.mocked(userRepository.findByEmailWithHash).mockResolvedValue(null)

    await expectAppError(
      authService.login({ email: 'ghost@b.com', password: 'whatever-password' }),
      'INVALID_CREDENTIALS',
    )
  })

  it('fails with the same code when the password is wrong', async () => {
    vi.mocked(userRepository.findByEmailWithHash).mockResolvedValue({ ...row, passwordHash })

    await expectAppError(
      authService.login({ email: 'a@b.com', password: 'not-the-password' }),
      'INVALID_CREDENTIALS',
    )
  })

  it('returns the user and a fresh token pair on correct credentials', async () => {
    vi.mocked(userRepository.findByEmailWithHash).mockResolvedValue({ ...row, passwordHash })

    const result = await authService.login({ email: 'a@b.com', password: 'a-long-enough-password' })

    expect(result.user.id).toBe('u1')
    expect(result.user).not.toHaveProperty('passwordHash')
    expect(refreshTokenRepository.issue).toHaveBeenCalledOnce()
  })
})

describe('refresh', () => {
  it('rejects an unknown or expired token', async () => {
    vi.mocked(refreshTokenRepository.consume).mockResolvedValue({ status: 'invalid' })

    await expectAppError(authService.refresh('some-token'), 'INVALID_REFRESH_TOKEN')
  })

  it('surfaces reuse as its own code so it can be logged as a security event', async () => {
    vi.mocked(refreshTokenRepository.consume).mockResolvedValue({
      status: 'reuse_detected',
      userId: 'u1',
      familyId: 'fam-1',
    })

    await expectAppError(authService.refresh('replayed-token'), 'TOKEN_REUSE_DETECTED')
  })

  it('rejects when the token is valid but the user no longer exists', async () => {
    vi.mocked(refreshTokenRepository.consume).mockResolvedValue({
      status: 'ok',
      userId: 'gone',
      familyId: 'fam-1',
    })
    vi.mocked(userRepository.findById).mockResolvedValue(null)

    await expectAppError(authService.refresh('orphan-token'), 'INVALID_REFRESH_TOKEN')
  })

  it('rotates within the same family on success', async () => {
    vi.mocked(refreshTokenRepository.consume).mockResolvedValue({
      status: 'ok',
      userId: 'u1',
      familyId: 'fam-1',
    })
    vi.mocked(userRepository.findById).mockResolvedValue(row)

    const result = await authService.refresh('current-token')

    expect(refreshTokenRepository.consume).toHaveBeenCalledWith(hashRefreshToken('current-token'))
    expect(result.user.id).toBe('u1')
    expect(vi.mocked(refreshTokenRepository.issue).mock.calls[0]?.[0]?.familyId).toBe('fam-1')
  })
})

describe('logout', () => {
  it('is a no-op without a token', async () => {
    await authService.logout(undefined)
    expect(refreshTokenRepository.revokeFamilyByTokenHash).not.toHaveBeenCalled()
  })

  it('revokes the family of the presented token by hash', async () => {
    vi.mocked(refreshTokenRepository.revokeFamilyByTokenHash).mockResolvedValue(true)

    await authService.logout('the-token')

    expect(refreshTokenRepository.revokeFamilyByTokenHash).toHaveBeenCalledWith(
      hashRefreshToken('the-token'),
    )
  })
})

describe('logoutEverywhere', () => {
  it('reports how many sessions were revoked', async () => {
    vi.mocked(refreshTokenRepository.revokeAllForUser).mockResolvedValue(3)
    await expect(authService.logoutEverywhere('u1')).resolves.toBe(3)
  })
})

describe('authenticate', () => {
  it('returns null for an invalid token without touching the database', async () => {
    await expect(authService.authenticate('garbage')).resolves.toBeNull()
    expect(userRepository.findById).not.toHaveBeenCalled()
  })

  it('returns null when the signature is valid but the user was deleted', async () => {
    const { token } = await signAccessToken({ sub: 'gone', email: 'a@b.com' })
    vi.mocked(userRepository.findById).mockResolvedValue(null)

    await expect(authService.authenticate(token)).resolves.toBeNull()
  })

  it('returns the public user for a valid token', async () => {
    const { token } = await signAccessToken({ sub: 'u1', email: 'a@b.com' })
    vi.mocked(userRepository.findById).mockResolvedValue(row)

    const user = await authService.authenticate(token)

    expect(user?.id).toBe('u1')
    expect(userRepository.findById).toHaveBeenCalledWith('u1')
  })
})

describe('setSubscriptionTier', () => {
  it('persists through the repository and maps the result', async () => {
    vi.mocked(userRepository.setTier).mockResolvedValue({ ...row, typeSubscription: 'PRO' })

    const user = await authService.setSubscriptionTier('u1', 'PRO')

    expect(userRepository.setTier).toHaveBeenCalledWith('u1', 'PRO')
    expect(user.typeSubscription).toBe('PRO')
  })

  it('maps Prisma P2025 (no such row) to USER_NOT_FOUND', async () => {
    vi.mocked(userRepository.setTier).mockRejectedValue({ code: 'P2025' })
    await expectAppError(authService.setSubscriptionTier('ghost', 'PRO'), 'USER_NOT_FOUND')
  })

  it('rethrows unexpected repository errors untouched', async () => {
    const boom = new Error('db unavailable')
    vi.mocked(userRepository.setTier).mockRejectedValue(boom)
    await expect(authService.setSubscriptionTier('u1', 'PRO')).rejects.toBe(boom)
  })
})

describe('getUser', () => {
  it('throws USER_NOT_FOUND for an unknown id', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(null)
    await expectAppError(authService.getUser('ghost'), 'USER_NOT_FOUND')
  })

  it('returns the public user', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(row)
    await expect(authService.getUser('u1')).resolves.toEqual({ ...row, typeSubscription: 'FREE' })
  })
})
