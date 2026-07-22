import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { currentUser, requireAuth } from '../../src/middlewares/auth.middleware.js'
import { AppError } from '../../src/shared/errors/AppError.js'

function makeReq(headers: Record<string, unknown> = {}): Request {
  return { headers } as unknown as Request
}

const res = {} as Response

describe('requireAuth', () => {
  it('attaches req.user and calls next() when the header is present', () => {
    const req = makeReq({ 'x-user-id': 'user-1' })
    const next = vi.fn() as NextFunction

    requireAuth(req, res, next)

    expect(req.user).toEqual({ id: 'user-1' })
    expect(next).toHaveBeenCalledWith()
  })

  it('rejects a missing header with 401 UNAUTHENTICATED', () => {
    const req = makeReq()
    const next = vi.fn() as NextFunction

    requireAuth(req, res, next)

    expect(req.user).toBeUndefined()
    const error = vi.mocked(next).mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(401)
    expect(error.code).toBe('UNAUTHENTICATED')
  })

  it('rejects an empty header value', () => {
    const req = makeReq({ 'x-user-id': '' })
    const next = vi.fn() as NextFunction

    requireAuth(req, res, next)

    const error = vi.mocked(next).mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(401)
  })

  it('rejects a non-string header (repeated header arrives as an array)', () => {
    const req = makeReq({ 'x-user-id': ['a', 'b'] })
    const next = vi.fn() as NextFunction

    requireAuth(req, res, next)

    const error = vi.mocked(next).mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(401)
  })
})

describe('currentUser', () => {
  it('returns the user requireAuth attached', () => {
    const req = makeReq({ 'x-user-id': 'user-1' })
    requireAuth(req, res, vi.fn() as NextFunction)
    expect(currentUser(req)).toEqual({ id: 'user-1' })
  })

  it('throws 401 when no user is attached', () => {
    const req = makeReq()
    expect(() => currentUser(req)).toThrowError(AppError)
    try {
      currentUser(req)
    } catch (error) {
      expect((error as AppError).status).toBe(401)
      expect((error as AppError).code).toBe('UNAUTHENTICATED')
    }
  })
})
