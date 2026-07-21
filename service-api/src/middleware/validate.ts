import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { HttpError } from '../utils/http-error.js'

interface ValidateOptions {
  errorStatus?: number
  errorCode?: string
  errorMessage?: string
}

/**
 * Parses req.body against a schema and replaces it with the parsed value, so
 * handlers only ever see normalised input (trimmed, lowercased email, ...).
 * The error overrides exist for login, where field-level detail would tell an
 * attacker which half of the credential pair to keep working on.
 */
export function validate(schema: ZodType, options: ValidateOptions = {}) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      next(
        new HttpError(
          options.errorStatus ?? 422,
          options.errorCode ?? 'VALIDATION_ERROR',
          options.errorMessage ?? issue?.message ?? 'Invalid request body',
        ),
      )
      return
    }
    req.body = parsed.data
    next()
  }
}
