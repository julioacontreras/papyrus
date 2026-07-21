import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import rateLimit from 'express-rate-limit'
import { authService } from '@folio/auth'
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  setAuthCookies,
} from '../../lib/cookies.js'
import { HttpError } from '../../lib/http-error.js'
import { currentUser, requireAuth } from '../../middleware/require-auth.js'
import { loginSchema, registerSchema } from './auth.schemas.js'

/**
 * Auth endpoints. Every handler is a thin translation: validate, call
 * authService, move the result into cookies. No auth decision is made here.
 *
 *   POST /auth/register  201  create account, sign in
 *   POST /auth/login     200  exchange credentials for cookies
 *   POST /auth/refresh   200  rotate the refresh token, reissue both
 *   POST /auth/logout    204  revoke this device's token family
 *   GET  /auth/me        200  the signed-in user
 */
export const authRouter: Router = Router()

/**
 * Credential endpoints are the ones worth guessing against, so they get a
 * tighter limit than the rest of the API. Keyed by IP; a real deployment
 * behind a proxy needs `app.set('trust proxy', ...)` for this to be accurate.
 */
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } },
})

/** Refresh is called routinely by every open tab, so its ceiling is higher. */
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } },
})

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

authRouter.post(
  '/register',
  credentialsLimiter,
  handle(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input')
    }

    const { user, tokens } = await authService.register(parsed.data)
    setAuthCookies(res, tokens)
    res.status(201).json({ user })
  }),
)

authRouter.post(
  '/login',
  credentialsLimiter,
  handle(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      // One generic message: field-level detail on a login form tells an
      // attacker which half of the pair to keep working on.
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    }

    const { user, tokens } = await authService.login(parsed.data)
    setAuthCookies(res, tokens)
    res.status(200).json({ user })
  }),
)

authRouter.post(
  '/refresh',
  refreshLimiter,
  handle(async (req, res) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE]
    if (typeof token !== 'string' || token.length === 0) {
      throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired session')
    }

    try {
      const { user, tokens } = await authService.refresh(token)
      setAuthCookies(res, tokens)
      res.status(200).json({ user })
    } catch (error) {
      // The session is over either way — leaving a dead cookie in place makes
      // the client retry a token that can never succeed again.
      clearAuthCookies(res)
      throw error
    }
  }),
)

authRouter.post(
  '/logout',
  handle(async (req, res) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE]
    await authService.logout(typeof token === 'string' ? token : undefined)
    clearAuthCookies(res)
    // 204 unconditionally: logout is idempotent and its outcome is not a
    // useful signal to anyone probing it.
    res.status(204).end()
  }),
)

authRouter.get(
  '/me',
  requireAuth,
  handle(async (req, res) => {
    res.status(200).json({ user: currentUser(req) })
  }),
)
