import type { Request, Response } from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '../shared/errors/AppError.js'
import { errorHandler } from './error.middleware.js'

function mockResponse(headersSent = false) {
  const res = { headersSent, status: vi.fn(), json: vi.fn() }
  res.status.mockReturnValue(res)
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>
    json: ReturnType<typeof vi.fn>
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('errorHandler', () => {
  it('serializes an AppError as { error: { code, message } } with its status', () => {
    const res = mockResponse()
    const next = vi.fn()

    errorHandler(new AppError(409, 'EMAIL_TAKEN', 'Taken'), {} as Request, res, next)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({ error: { code: 'EMAIL_TAKEN', message: 'Taken' } })
    expect(next).not.toHaveBeenCalled()
  })

  it('logs token reuse as a security event', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = mockResponse()

    errorHandler(
      new AppError(401, 'TOKEN_REUSE_DETECTED', 'Session revoked'),
      {} as Request,
      res,
      vi.fn(),
    )

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[security]'))
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it('hides unknown errors behind a 500 INTERNAL_ERROR', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = mockResponse()

    errorHandler(new Error('db exploded'), {} as Request, res, vi.fn())

    expect(error).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      // Outside production the message carries the original error for debugging.
      error: { code: 'INTERNAL_ERROR', message: 'Error: db exploded' },
    })
  })

  it('delegates to next() when headers were already sent', () => {
    const res = mockResponse(true)
    const next = vi.fn()
    const boom = new Error('late failure')

    errorHandler(boom, {} as Request, res, next)

    expect(next).toHaveBeenCalledWith(boom)
    expect(res.status).not.toHaveBeenCalled()
  })
})
