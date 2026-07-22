import type { NextFunction, Request, Response } from 'express'
import { isAuthError } from '@papyrus/auth'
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

  if (isAuthError(error)) {
    if (error.code === 'TOKEN_REUSE_DETECTED') {
      // Worth a log line of its own: this is a stolen-token signal, not churn.
      console.warn('[security] refresh token reuse detected; family revoked')
    }
    // AppError carries its HTTP status; the thrower decides once.
    res.status(error.status).json({
      error: { code: error.code, message: error.message },
    })
    return
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }

  // Anything unrecognised is a bug. Log it in full, tell the client nothing.
  console.error('[api] unhandled error', error)
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.isProduction ? 'Something went wrong' : String(error),
    },
  })
}
