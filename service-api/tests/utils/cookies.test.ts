import { describe, expect, it, vi } from 'vitest'
import type { Response } from 'express'
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  setAuthCookies,
  clearAuthCookies,
} from '../../src/utils/cookies.js'
import { makeTokens } from '../helpers/auth.js'

function makeRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response
}

describe('setAuthCookies', () => {
  it('sets the access cookie on / and the refresh cookie scoped to the refresh path', () => {
    const res = makeRes()
    const tokens = makeTokens()

    setAuthCookies(res, tokens)

    expect(res.cookie).toHaveBeenCalledWith(
      ACCESS_COOKIE,
      tokens.accessToken,
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        expires: tokens.accessTokenExpiresAt,
      }),
    )
    expect(res.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      tokens.refreshToken,
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: REFRESH_COOKIE_PATH,
        expires: tokens.refreshTokenExpiresAt,
      }),
    )
  })
})

describe('clearAuthCookies', () => {
  it('clears both cookies with matching path and flags', () => {
    const res = makeRes()

    clearAuthCookies(res)

    expect(res.clearCookie).toHaveBeenCalledWith(
      ACCESS_COOKIE,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    )
    expect(res.clearCookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: REFRESH_COOKIE_PATH }),
    )
  })
})
