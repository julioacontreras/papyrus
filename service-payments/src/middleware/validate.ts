import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { HttpError } from '../utils/http-error.js'

/**
 * Parses req.body against a schema and replaces it with the parsed value, so
 * handlers only ever see normalised input.
 */
export function validate(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      next(new HttpError(422, 'VALIDATION_ERROR', issue?.message ?? 'Invalid request body'))
      return
    }
    req.body = parsed.data
    next()
  }
}
