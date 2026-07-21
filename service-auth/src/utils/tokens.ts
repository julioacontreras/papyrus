import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import { authConfig } from '../config/env.js'
import type { AccessTokenClaims } from '../models/user.model.js'

/**
 * Access tokens are stateless JWTs — verifying one costs no database round
 * trip, which is the whole point of keeping them short-lived. Refresh tokens
 * are the opposite: opaque, random, and only meaningful against a row.
 */

export interface SignedAccessToken {
  token: string
  expiresAt: Date
}

export async function signAccessToken(claims: AccessTokenClaims): Promise<SignedAccessToken> {
  const issuedAt = Math.floor(Date.now() / 1000)
  const expiresAtSeconds = issuedAt + authConfig.accessTokenTtlSeconds

  const token = await new SignJWT({ email: claims.email })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuedAt(issuedAt)
    .setNotBefore(issuedAt)
    .setExpirationTime(expiresAtSeconds)
    .setIssuer(authConfig.issuer)
    .setAudience(authConfig.audience)
    .sign(authConfig.jwtSecret)

  return { token, expiresAt: new Date(expiresAtSeconds * 1000) }
}

/**
 * Returns null on any failure — expired, wrong signature, wrong issuer,
 * malformed. Callers get one bit of information, so no branch of theirs can
 * treat "tampered" differently from "expired" and become an oracle.
 */
export async function verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, authConfig.jwtSecret, {
      issuer: authConfig.issuer,
      audience: authConfig.audience,
      algorithms: ['HS256'],
    })

    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return null
    }
    return { sub: payload.sub, email: payload.email }
  } catch {
    return null
  }
}

/** 256 bits of CSPRNG output. The value is shown to the client exactly once. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

/**
 * SHA-256 and not argon2: the input is already high-entropy random, so key
 * stretching buys nothing, and refresh happens on a hot path where a 19 MiB
 * hash per request would be a self-inflicted denial of service.
 */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Constant-time compare for hex digests of equal length. */
export function refreshTokenHashEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function refreshTokenExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + authConfig.refreshTokenTtlDays * 24 * 60 * 60 * 1000)
}
