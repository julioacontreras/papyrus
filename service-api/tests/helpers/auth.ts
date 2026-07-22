import { vi } from 'vitest'
import type { PublicUser, TokenPair } from '@papyrus/auth'

/**
 * Shared fixtures for tests that mock @papyrus/auth. The vi.mock factory itself
 * must live in each test file (vitest hoists it), but the shapes it returns
 * are built here so every suite agrees on what a user and a token pair look
 * like.
 */

export function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'user@example.com',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    typeSubscription: 'FREE',
    ...overrides,
  } as PublicUser
}

export function makeTokens(): TokenPair {
  return {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    accessTokenExpiresAt: new Date('2026-01-01T01:00:00.000Z'),
    refreshTokenExpiresAt: new Date('2026-01-08T00:00:00.000Z'),
  } as TokenPair
}

/** The module shape vi.mock('@papyrus/auth', ...) factories should return. */
export function mockAuthModule() {
  class AppError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message)
      this.name = 'AppError'
    }
  }
  const authService = {
    register: vi.fn(),
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    authenticate: vi.fn(),
    getUser: vi.fn(),
  }
  const isAppError = (error: unknown): error is InstanceType<typeof AppError> =>
    error instanceof AppError
  return {
    authService,
    AppError,
    AuthError: AppError,
    isAppError,
    isAuthError: isAppError,
  }
}
