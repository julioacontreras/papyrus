import type { NextFunction, Request, Response } from 'express'
import { authConfig } from '../config/env.js'
import { AppError } from '../shared/errors/AppError.js'

/**
 * Guard for service-to-service routes: callers prove they are inside the
 * perimeter with the shared `INTERNAL_API_KEY` in the `x-internal-key` header.
 * No user identity involved, so this never touches cookies or req.user.
 */
export function requireInternal(req: Request, _res: Response, next: NextFunction): void {
  if (req.header('x-internal-key') !== authConfig.internalApiKey) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Internal key required'))
    return
  }
  next()
}
