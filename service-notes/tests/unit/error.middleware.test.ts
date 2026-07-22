import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { errorHandler } from '../../src/middlewares/error.middleware.js'
import { AppError } from '../../src/shared/errors/AppError.js'

const req = {} as Request

function fakeResponse(headersSent = false) {
  const res = {
    headersSent,
    status: vi.fn(),
    json: vi.fn(),
  }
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
  it('delegates to next() when headers were already sent', () => {
    const res = fakeResponse(true)
    const next = vi.fn() as NextFunction
    const boom = new Error('late')

    errorHandler(boom, req, res, next)

    expect(next).toHaveBeenCalledWith(boom)
    expect(res.status).not.toHaveBeenCalled()
  })

  it('maps an AppError to its status, code, and message', () => {
    const res = fakeResponse()
    const next = vi.fn() as NextFunction

    errorHandler(new AppError(404, 'NOT_FOUND', 'Document not found'), req, res, next)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'NOT_FOUND', message: 'Document not found' },
    })
    expect(next).not.toHaveBeenCalled()
  })

  it('logs unknown errors and answers 500 with the error detail outside production', () => {
    const res = fakeResponse()
    const next = vi.fn() as NextFunction
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    errorHandler(new Error('db exploded'), req, res, next)

    expect(logSpy).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_ERROR', message: 'Error: db exploded' },
    })
  })

  it('handles non-Error throwables', () => {
    const res = fakeResponse()
    const next = vi.fn() as NextFunction
    vi.spyOn(console, 'error').mockImplementation(() => {})

    errorHandler('string failure', req, res, next)

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_ERROR', message: 'string failure' },
    })
  })
})
