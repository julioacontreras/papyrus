import type { NextFunction, Request, Response } from 'express'
import { authService } from '../services/auth.service.js'
import { REFRESH_COOKIE } from '../shared/constants.js'
import { AppError } from '../shared/errors/AppError.js'
import { clearAuthCookies, setAuthCookies } from '../utils/cookies.js'
import { ok } from '../utils/response.js'
import { currentUser } from '../middlewares/auth.middleware.js'

/**
 * Every handler is a thin translation: take validated input, call
 * authService, move the result into cookies and a status code. No auth
 * decision is made here.
 */

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

export const authController = {
  /** POST /auth/register — 201, sets both cookies. Body already validated. */
  register: handle(async (req, res) => {
    const { user, tokens } = await authService.register(req.body)
    setAuthCookies(res, tokens)
    ok(res, 201, { user })
  }),

  /** POST /auth/login — 200, replaces both cookies. */
  login: handle(async (req, res) => {
    const { user, tokens } = await authService.login(req.body)
    setAuthCookies(res, tokens)
    ok(res, 200, { user })
  }),

  /** POST /auth/refresh — 200, rotates the refresh token and reissues both cookies. */
  refresh: handle(async (req, res) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE]
    if (typeof token !== 'string' || token.length === 0) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired session')
    }

    try {
      const { user, tokens } = await authService.refresh(token)
      setAuthCookies(res, tokens)
      ok(res, 200, { user })
    } catch (error) {
      // The session is over either way — leaving a dead cookie in place makes
      // the client retry a token that can never succeed again.
      clearAuthCookies(res)
      throw error
    }
  }),

  /** POST /auth/logout — 204, revokes this device's token family. */
  logout: handle(async (req, res) => {
    const token: unknown = req.cookies?.[REFRESH_COOKIE]
    await authService.logout(typeof token === 'string' ? token : undefined)
    clearAuthCookies(res)
    // 204 unconditionally: logout is idempotent and its outcome is not a
    // useful signal to anyone probing it.
    res.status(204).end()
  }),

  /** GET /auth/me — 200, the signed-in user. requireAuth runs first. */
  me: handle(async (req, res) => {
    ok(res, 200, { user: currentUser(req) })
  }),
}
