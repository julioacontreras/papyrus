import type { NextFunction, Request, Response } from 'express'
import Stripe from 'stripe'
import { env } from '../config/env.js'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error)
    return
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }

  // Card declines, invalid payment methods, etc. Stripe's message is already
  // written for end users, and the card error code (e.g. card_declined) is
  // what the frontend switches on.
  if (error instanceof Stripe.errors.StripeError) {
    const status = error.statusCode ?? 502
    res.status(status).json({
      error: {
        code: error.code ?? 'STRIPE_ERROR',
        message: error.message,
        declineCode: error instanceof Stripe.errors.StripeCardError ? error.decline_code : undefined,
      },
    })
    return
  }

  // Anything unrecognised is a bug. Log it in full, tell the client nothing.
  console.error('[payments] unhandled error', error)
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.isProduction ? 'Something went wrong' : String(error),
    },
  })
}
