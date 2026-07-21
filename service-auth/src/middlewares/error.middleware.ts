import type { NextFunction, Request, Response } from 'express'
import { env } from '../config/env.js'
import { isAppError } from '../shared/errors/AppError.js'
import { logger } from '../utils/logger.js'
import { fail } from '../utils/response.js'

/** The one place errors become HTTP responses. */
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

  if (isAppError(error)) {
    if (error.code === 'TOKEN_REUSE_DETECTED') {
      // Worth a log line of its own: this is a stolen-token signal, not churn.
      logger.warn('[security] refresh token reuse detected; family revoked')
    }
    fail(res, error.status, error.code, error.message)
    return
  }

  // Anything unrecognised is a bug. Log it in full, tell the client nothing.
  logger.error('unhandled error', error)
  fail(
    res,
    500,
    'INTERNAL_ERROR',
    env.isProduction ? 'Something went wrong' : String(error),
  )
}
