import type { CookieOptions, Response } from 'express'
import type { TokenPair } from '@papyrus/auth'
import { env } from '../config/env.js'

/**
 * Tokens live in httpOnly cookies, never in a body the frontend could store
 * in localStorage. That removes XSS-readable credentials from the design
 * rather than mitigating them.
 */

export const ACCESS_COOKIE = 'at'
export const REFRESH_COOKIE = 'rt'

/**
 * Scoped to the refresh endpoint: the browser will not attach it elsewhere.
 * This is the browser-visible path — the Vite proxy forwards /api/* verbatim,
 * so it must carry the /api prefix or the cookie never reaches refresh.
 */
export const REFRESH_COOKIE_PATH = '/api/auth/refresh'

function baseOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    // Lax, not Strict: the Stripe redirect back to the app is a cross-site
    // top-level navigation, and Strict would arrive signed out.
    sameSite: 'lax',
  }
}

export function setAuthCookies(res: Response, tokens: TokenPair): void {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...baseOptions(),
    path: '/',
    expires: tokens.accessTokenExpiresAt,
  })
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...baseOptions(),
    path: REFRESH_COOKIE_PATH,
    expires: tokens.refreshTokenExpiresAt,
  })
}

/** Clearing must repeat path and flags exactly, or the browser keeps the cookie. */
export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...baseOptions(), path: '/' })
  res.clearCookie(REFRESH_COOKIE, { ...baseOptions(), path: REFRESH_COOKIE_PATH })
}
