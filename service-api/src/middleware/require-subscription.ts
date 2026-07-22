import type { NextFunction, Request, Response } from 'express'
import { currentUser } from './require-auth.js'
import { HttpError } from '../utils/http-error.js'

/**
 * Server-side gate for PRO-only routes. Currently unmounted — documents moved
 * to a per-create free-tier cap (`x-doc-limit`, see documents.routes.ts) —
 * but kept for the next PRO-only surface. Must run after requireAuth, since it
 * reads the `req.user` that requireAuth loaded fresh from the database — the
 * tier is never taken from the token or anything the client sent. The
 * frontend's RequireSubscription guard is only a rendering convenience; this
 * middleware is the actual boundary.
 */
export function requireSubscription(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  try {
    const user = currentUser(req)
    if (user.typeSubscription !== 'PRO') {
      throw new HttpError(
        403,
        'SUBSCRIPTION_REQUIRED',
        'A PRO subscription is required for this action',
      )
    }
    next()
  } catch (error) {
    next(error)
  }
}
