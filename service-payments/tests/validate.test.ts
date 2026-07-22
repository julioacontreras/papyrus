import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { validate } from '../src/middleware/validate.js'
import { HttpError } from '../src/utils/http-error.js'

const schema = z.object({ name: z.string().min(1, 'name is required') })
const res = {} as Response

describe('validate', () => {
  it('replaces req.body with the parsed value and calls next with no error', () => {
    const req = { body: { name: 'ada', extra: 'dropped' } } as Request
    const next = vi.fn() as NextFunction

    validate(schema)(req, res, next)

    expect(req.body).toEqual({ name: 'ada' })
    expect(next).toHaveBeenCalledWith()
  })

  it('forwards a 422 HttpError with the first issue message on invalid input', () => {
    const req = { body: { name: '' } } as Request
    const next = vi.fn() as NextFunction

    validate(schema)(req, res, next)

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[0][0] as HttpError
    expect(error).toBeInstanceOf(HttpError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('name is required')
  })

  it('handles a body that is not an object', () => {
    const req = { body: undefined } as unknown as Request
    const next = vi.fn() as NextFunction

    validate(schema)(req, res, next)

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[0][0] as HttpError
    expect(error.status).toBe(422)
  })
})
