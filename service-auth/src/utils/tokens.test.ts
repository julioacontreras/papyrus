import { SignJWT } from 'jose'
import { describe, expect, it } from 'vitest'
import { authConfig } from '../config/env.js'
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  refreshTokenHashEquals,
  signAccessToken,
  verifyAccessToken,
} from './tokens.js'

describe('access tokens', () => {
  it('round-trips claims through sign and verify', async () => {
    const { token, expiresAt } = await signAccessToken({ sub: 'user-1', email: 'a@b.com' })

    expect(expiresAt.getTime()).toBeGreaterThan(Date.now())
    await expect(verifyAccessToken(token)).resolves.toEqual({ sub: 'user-1', email: 'a@b.com' })
  })

  it('returns null for a tampered token', async () => {
    const { token } = await signAccessToken({ sub: 'user-1', email: 'a@b.com' })
    const tampered = token.slice(0, -2) + 'xx'
    await expect(verifyAccessToken(tampered)).resolves.toBeNull()
  })

  it('returns null for garbage input', async () => {
    await expect(verifyAccessToken('not-a-jwt')).resolves.toBeNull()
    await expect(verifyAccessToken('')).resolves.toBeNull()
  })

  it('returns null for a token signed with a different secret', async () => {
    const otherSecret = new TextEncoder().encode('another-secret-that-is-32-characters!')
    const now = Math.floor(Date.now() / 1000)
    const forged = await new SignJWT({ email: 'a@b.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setIssuedAt(now)
      .setExpirationTime(now + 900)
      .setIssuer(authConfig.issuer)
      .setAudience(authConfig.audience)
      .sign(otherSecret)

    await expect(verifyAccessToken(forged)).resolves.toBeNull()
  })

  it('returns null for an expired token', async () => {
    const past = Math.floor(Date.now() / 1000) - 3600
    const expired = await new SignJWT({ email: 'a@b.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setIssuedAt(past)
      .setExpirationTime(past + 60)
      .setIssuer(authConfig.issuer)
      .setAudience(authConfig.audience)
      .sign(authConfig.jwtSecret)

    await expect(verifyAccessToken(expired)).resolves.toBeNull()
  })

  it('returns null when the payload is missing sub or email', async () => {
    const now = Math.floor(Date.now() / 1000)
    const noSubject = await new SignJWT({ email: 'a@b.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt(now)
      .setExpirationTime(now + 900)
      .setIssuer(authConfig.issuer)
      .setAudience(authConfig.audience)
      .sign(authConfig.jwtSecret)

    await expect(verifyAccessToken(noSubject)).resolves.toBeNull()
  })
})

describe('refresh tokens', () => {
  it('generates unique, url-safe tokens', () => {
    const a = generateRefreshToken()
    const b = generateRefreshToken()

    expect(a).not.toBe(b)
    // 32 bytes → 43 base64url chars, no padding.
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('hashes deterministically to a hex sha-256 digest', () => {
    const token = generateRefreshToken()
    const digest = hashRefreshToken(token)

    expect(digest).toMatch(/^[0-9a-f]{64}$/)
    expect(hashRefreshToken(token)).toBe(digest)
    expect(hashRefreshToken('other')).not.toBe(digest)
  })

  it('compares digests in constant time', () => {
    const digest = hashRefreshToken('a token')

    expect(refreshTokenHashEquals(digest, digest)).toBe(true)
    expect(refreshTokenHashEquals(digest, hashRefreshToken('another'))).toBe(false)
    expect(refreshTokenHashEquals(digest, 'short')).toBe(false)
  })

  it('computes expiry from the configured TTL in days', () => {
    const from = new Date('2026-01-01T00:00:00Z')
    const expiry = refreshTokenExpiry(from)
    const days = (expiry.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)

    expect(days).toBe(authConfig.refreshTokenTtlDays)
  })
})
