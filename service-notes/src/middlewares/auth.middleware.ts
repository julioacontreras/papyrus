import type { NextFunction, Request, Response } from 'express'
import { USER_ID_HEADER } from '../shared/constants.js'
import { AppError } from '../shared/errors/AppError.js'

/**
 * The only way a request acquires an identity. This is an internal service:
 * it is never exposed to the public internet, so it trusts the user id the
 * gateway forwards in the `x-user-id` header instead of verifying tokens.
 * Downstream handlers may treat `req.user` as trustworthy precisely because
 * this is the sole writer.
 */
export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const userId = req.headers[USER_ID_HEADER]
  if (typeof userId !== 'string' || userId.length === 0) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Missing user identity header'))
    return
  }

  req.user = { id: userId }
  next()
}

/** Narrowing helper so handlers do not have to re-check what requireAuth guaranteed. */
export function currentUser(req: Request): { id: string } {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing user identity header')
  }
  return req.user
}
