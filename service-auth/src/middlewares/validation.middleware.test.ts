import type { Request } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { loginSchema, registerSchema } from '../validators/auth.validator.js'
import { AppError } from '../shared/errors/AppError.js'
import { validate } from './validation.middleware.js'

function run(middleware: ReturnType<typeof validate>, body: unknown) {
  const req = { body } as Request
  const next = vi.fn()
  middleware(req, {} as never, next)
  return { req, next }
}

describe('validate', () => {
  it('replaces req.body with the sanitized parse result and calls next()', () => {
    const { req, next } = run(validate(registerSchema), {
      email: '  User@B.com ',
      password: 'a-long-enough-password',
      extra: 'stripped',
    })

    expect(next).toHaveBeenCalledWith()
    expect(req.body).toEqual({ email: 'user@b.com', password: 'a-long-enough-password' })
  })

  it('fails with 422 VALIDATION_ERROR and the first issue message by default', () => {
    const { next } = run(validate(registerSchema), { email: 'a@b.com', password: 'short' })

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('Use at least 12 characters')
  })

  it('downgrades to the configured generic error when options are given', () => {
    const { next } = run(
      validate(loginSchema, {
        errorStatus: 401,
        errorCode: 'INVALID_CREDENTIALS',
        errorMessage: 'Invalid email or password',
      }),
      { email: 'not-an-email', password: '' },
    )

    const error = next.mock.calls[0]?.[0] as AppError
    expect(error.status).toBe(401)
    expect(error.code).toBe('INVALID_CREDENTIALS')
    expect(error.message).toBe('Invalid email or password')
  })
})
