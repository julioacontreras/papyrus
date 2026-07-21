import type { Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import type { TokenPair } from '../models/user.model.js'
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_COOKIE_PATH } from '../shared/constants.js'
import { clearAuthCookies, setAuthCookies } from './cookies.js'

function mockResponse() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response
}

const tokens: TokenPair = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  accessTokenExpiresAt: new Date('2026-01-01T00:15:00Z'),
  refreshTokenExpiresAt: new Date('2026-01-31T00:00:00Z'),
}

describe('setAuthCookies', () => {
  it('sets both cookies httpOnly, with the refresh cookie scoped to its endpoint', () => {
    const res = mockResponse()
    setAuthCookies(res, tokens)

    expect(res.cookie).toHaveBeenCalledWith(ACCESS_COOKIE, 'access-token', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
      expires: tokens.accessTokenExpiresAt,
    })
    expect(res.cookie).toHaveBeenCalledWith(REFRESH_COOKIE, 'refresh-token', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      expires: tokens.refreshTokenExpiresAt,
    })
  })
})

describe('clearAuthCookies', () => {
  it('clears both cookies repeating path and flags exactly', () => {
    const res = mockResponse()
    clearAuthCookies(res)

    expect(res.clearCookie).toHaveBeenCalledWith(ACCESS_COOKIE, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    })
    expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
    })
  })
})
