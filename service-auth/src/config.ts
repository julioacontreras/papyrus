/**
 * Configuration is read once, at import time, and fails loudly. A missing
 * JWT secret must stop the process — falling back to a default would mean
 * every deployment that forgot the variable shares a signing key.
 */

function required(name: string): string {
  const value = process.env[name]
  if (!value || value.length === 0) {
    throw new Error(`[service-auth] missing required environment variable: ${name}`)
  }
  return value
}

function optionalInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`[service-auth] ${name} must be a positive integer, got: ${raw}`)
  }
  return parsed
}

export const authConfig = {
  /** HS256 signing key for access tokens. At least 32 bytes. */
  get jwtSecret(): Uint8Array {
    const secret = required('JWT_SECRET')
    if (secret.length < 32) {
      throw new Error('[service-auth] JWT_SECRET must be at least 32 characters')
    }
    return new TextEncoder().encode(secret)
  },
  issuer: process.env.JWT_ISSUER ?? 'folio-auth',
  audience: process.env.JWT_AUDIENCE ?? 'folio-api',
  /** Short by design: revocation is handled by refusing to refresh. */
  accessTokenTtlSeconds: optionalInt('ACCESS_TOKEN_TTL_SECONDS', 15 * 60),
  refreshTokenTtlDays: optionalInt('REFRESH_TOKEN_TTL_DAYS', 30),
} as const
