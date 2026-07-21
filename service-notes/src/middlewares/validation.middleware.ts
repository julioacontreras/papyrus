import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { AppError } from '../shared/errors/AppError.js'

/**
 * Validation happens at the edge so the service never sees a shape it did not
 * ask for. The parsed (trimmed, defaulted) value replaces `req.body`, so
 * controllers read sanitized input only.
 */
export function validate(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      next(
        new AppError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input'),
      )
      return
    }
    req.body = parsed.data
    next()
  }
}
