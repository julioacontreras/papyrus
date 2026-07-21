import type { Request } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../services/auth.service.js', () => ({
  authService: { authenticate: vi.fn() },
}))

import { authService } from '../services/auth.service.js'
import { ACCESS_COOKIE } from '../shared/constants.js'
import { AppError } from '../shared/errors/AppError.js'
import type { PublicUser } from '../models/user.model.js'
import { currentUser, requireAuth } from './auth.middleware.js'

const user: PublicUser = {
  id: 'u1',
  email: 'a@b.com',
  createdAt: new Date(),
  typeSubscription: 'FREE',
}

function makeRequest(cookies: Record<string, string> = {}): Request {
  return { cookies } as unknown as Request
}

beforeEach(() => {
  vi.mocked(authService.authenticate).mockReset()
})

describe('requireAuth', () => {
  it('rejects a request without the access cookie', async () => {
    const next = vi.fn()
    await requireAuth(makeRequest(), {} as never, next)

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe('UNAUTHENTICATED')
    expect(authService.authenticate).not.toHaveBeenCalled()
  })

  it('rejects when the token does not authenticate', async () => {
    vi.mocked(authService.authenticate).mockResolvedValue(null)
    const next = vi.fn()

    await requireAuth(makeRequest({ [ACCESS_COOKIE]: 'bad-token' }), {} as never, next)

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error.code).toBe('UNAUTHENTICATED')
  })

  it('sets req.user and continues on a valid token', async () => {
    vi.mocked(authService.authenticate).mockResolvedValue(user)
    const req = makeRequest({ [ACCESS_COOKIE]: 'good-token' })
    const next = vi.fn()

    await requireAuth(req, {} as never, next)

    expect(authService.authenticate).toHaveBeenCalledWith('good-token')
    expect(req.user).toEqual(user)
    expect(next).toHaveBeenCalledWith()
  })
})

describe('currentUser', () => {
  it('returns the user requireAuth attached', () => {
    const req = makeRequest()
    req.user = user
    expect(currentUser(req)).toEqual(user)
  })

  it('throws UNAUTHENTICATED when no user is attached', () => {
    expect(() => currentUser(makeRequest())).toThrowError(AppError)
  })
})
