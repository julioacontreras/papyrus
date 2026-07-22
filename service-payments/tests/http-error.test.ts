import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import Stripe from 'stripe'
import { HttpError, errorHandler } from '../src/utils/http-error.js'

function makeRes(headersSent = false) {
  const res = {
    headersSent,
    status: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  return res as unknown as Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> }
}

describe('HttpError', () => {
  it('carries status, code and message', () => {
    const error = new HttpError(404, 'NOT_FOUND', 'missing')
    expect(error.status).toBe(404)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.message).toBe('missing')
    expect(error.name).toBe('HttpError')
    expect(error).toBeInstanceOf(Error)
  })
})

describe('errorHandler', () => {
  const req = {} as Request
  let next: NextFunction

  beforeEach(() => {
    next = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('delegates to next when headers were already sent', () => {
    const res = makeRes(true)
    const error = new Error('late')

    errorHandler(error, req, res, next)

    expect(next).toHaveBeenCalledWith(error)
    expect(res.status).not.toHaveBeenCalled()
  })

  it('serialises HttpError with its status and code', () => {
    const res = makeRes()

    errorHandler(new HttpError(422, 'VALIDATION_ERROR', 'bad input'), req, res, next)

    expect(res.status).toHaveBeenCalledWith(422)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'VALIDATION_ERROR', message: 'bad input' },
    })
  })

  it('maps Stripe card errors including the decline code', () => {
    const res = makeRes()
    const stripeError = Stripe.errors.StripeError.generate({
      type: 'card_error',
      code: 'card_declined',
      message: 'Your card was declined.',
      decline_code: 'insufficient_funds',
    })

    errorHandler(stripeError, req, res, next)

    expect(res.status).toHaveBeenCalledWith(502)
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'card_declined',
        message: 'Your card was declined.',
        declineCode: 'insufficient_funds',
      },
    })
  })

  it('uses the Stripe statusCode when present', () => {
    const res = makeRes()
    const stripeError = Stripe.errors.StripeError.generate({
      type: 'invalid_request_error',
      message: 'No such price',
    })
    stripeError.statusCode = 404

    errorHandler(stripeError, req, res, next)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'STRIPE_ERROR', message: 'No such price', declineCode: undefined },
    })
  })

  it('hides unknown errors behind a 500 and logs them', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = makeRes()

    errorHandler(new Error('secret internals'), req, res, next)

    expect(res.status).toHaveBeenCalledWith(500)
    const body = res.json.mock.calls[0][0]
    expect(body.error.code).toBe('INTERNAL_ERROR')
    // NODE_ENV=test is not production, so the message includes the error.
    expect(body.error.message).toContain('secret internals')
    expect(errorSpy).toHaveBeenCalled()
  })
})
