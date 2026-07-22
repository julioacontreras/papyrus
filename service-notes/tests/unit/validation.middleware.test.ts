import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { validate } from '../../src/middlewares/validation.middleware.js'
import { AppError } from '../../src/shared/errors/AppError.js'

const res = {} as Response

const schema = z.object({ title: z.string().trim().min(1, 'Title must not be empty') }).strict()

describe('validate', () => {
  it('replaces req.body with the parsed (sanitized) value and calls next()', () => {
    const req = { body: { title: '  hello  ' } } as unknown as Request
    const next = vi.fn() as NextFunction

    validate(schema)(req, res, next)

    expect(req.body).toEqual({ title: 'hello' })
    expect(next).toHaveBeenCalledWith()
  })

  it('forwards a 422 AppError with the first issue message on invalid input', () => {
    const req = { body: { title: '' } } as unknown as Request
    const next = vi.fn() as NextFunction

    validate(schema)(req, res, next)

    const error = vi.mocked(next).mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('Title must not be empty')
  })

  it('falls back to a generic message when zod provides no issue', () => {
    const emptyIssueSchema = {
      safeParse: () => ({ success: false, error: { issues: [] } }),
    } as unknown as z.ZodType

    const req = { body: {} } as unknown as Request
    const next = vi.fn() as NextFunction

    validate(emptyIssueSchema)(req, res, next)

    const error = vi.mocked(next).mock.calls[0]?.[0] as AppError
    expect(error.message).toBe('Invalid input')
  })
})
