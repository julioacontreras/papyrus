import type { NextFunction, Request, Response } from 'express'
import { authService } from '@papyrus/auth'
import type { PublicUser } from '@papyrus/auth'
import { ACCESS_COOKIE } from '../utils/cookies.js'
import { HttpError } from '../utils/http-error.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: PublicUser
    }
  }
}

/**
 * The only way a request acquires an identity. It reads the signed cookie and
 * nothing else — no `X-User-Id` header, no body field, no query parameter.
 * Downstream handlers may treat `req.user` as trustworthy precisely because
 * this is the sole writer.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token: unknown = req.cookies?.[ACCESS_COOKIE]
    if (typeof token !== 'string' || token.length === 0) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required')
    }

    const user = await authService.authenticate(token)
    if (user === null) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required')
    }

    req.user = user
    next()
  } catch (error) {
    next(error)
  }
}

/** Narrowing helper so handlers do not have to re-check what requireAuth guaranteed. */
export function currentUser(req: Request): PublicUser {
  if (!req.user) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required')
  }
  return req.user
}
