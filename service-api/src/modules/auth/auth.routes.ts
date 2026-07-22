import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authService } from '@papyrus/auth'
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from '../../utils/cookies.js'
import { HttpError } from '../../utils/http-error.js'
import { currentUser, requireAuth } from '../../middleware/require-auth.js'
import { validate } from '../../middleware/validate.js'
import { loginSchema, registerSchema } from './auth.schemas.js'
import { toSession } from './session.js'

/**
 * Auth endpoints as the frontend sees them, mounted under /api/auth.
 * Thin translations over @papyrus/auth's service layer — every auth decision
 * (hashing, rotation, reuse detection) lives in service-auth.
 *
 *   POST /api/auth/register  201  create account, sign in
 *   POST /api/auth/login     200  exchange credentials for cookies
 *   POST /api/auth/refresh   200  rotate the refresh token, reissue both
 *   POST /api/auth/logout    204  revoke this device's token family
 *   GET  /api/auth/me        200  the signed-in user + subscription verdict
 */
export const authRouter: Router = Router()

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

/**
 * Credential endpoints are the ones worth guessing against, so they get a
 * tighter limit than the rest of the service. Keyed by IP; a real deployment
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

authRouter.post(
  '/register',
  credentialsLimiter,
  validate(registerSchema),
  handle(async (req, res) => {
    const { user, tokens } = await authService.register(req.body)
    setAuthCookies(res, tokens)
    res.status(201).json(toSession(user))
  }),
)

authRouter.post(
  '/login',
  credentialsLimiter,
  // One generic message: field-level detail on a login form tells an attacker
  // which half of the pair to keep working on.
  validate(loginSchema, {
    errorStatus: 401,
    errorCode: 'INVALID_CREDENTIALS',
    errorMessage: 'Invalid email or password',
  }),
  handle(async (req, res) => {
    const { user, tokens } = await authService.login(req.body)
    setAuthCookies(res, tokens)
    res.status(200).json(toSession(user))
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
      res.status(200).json(toSession(user))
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
    res.status(200).json(toSession(currentUser(req)))
  }),
)
