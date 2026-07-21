import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { AppError } from '../shared/errors/AppError.js'

/**
 * Validation happens at the edge so the service never sees a shape it did not
 * ask for. The parsed (trimmed, lowercased) value replaces `req.body`, so
 * controllers read sanitized input only.
 *
 * `errorStatus`/`errorCode` exist for login: field-level 422 detail on a login
 * form tells an attacker which half of the pair to keep working on, so that
 * route downgrades every validation failure to the same generic 401.
 */
export function validate(
  schema: ZodType,
  options?: { errorStatus: number; errorCode: 'VALIDATION_ERROR' | 'INVALID_CREDENTIALS'; errorMessage: string },
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      if (options) {
        next(new AppError(options.errorStatus, options.errorCode, options.errorMessage))
        return
      }
      next(
        new AppError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input'),
      )
      return
    }
    req.body = parsed.data
    next()
  }
}
