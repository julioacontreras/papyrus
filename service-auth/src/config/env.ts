import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'

/**
 * Configuration is read once, at import time, and fails loudly. A missing
 * JWT secret must stop the process — falling back to a default would mean
 * every deployment that forgot the variable shares a signing key.
 */

// Resolved from this file rather than from process.cwd(): the server is
// started from the repo root as often as from service-auth/, and a
// cwd-relative path silently loads nothing in the first case.
const serviceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
loadEnv({ path: resolve(serviceRoot, '.env.local') })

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

export const env = {
  port: optionalInt('PORT', 6010),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  /**
   * Secure cookies require HTTPS, which dev does not have. Defaults to on in
   * production and off elsewhere, rather than to a single value that someone
   * has to remember to flip.
   */
  cookieSecure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production',
} as const

export const authConfig = {
  /** HS256 signing key for access tokens. At least 32 bytes. */
  get jwtSecret(): Uint8Array {
    const secret = required('JWT_SECRET')
    if (secret.length < 32) {
      throw new Error('[service-auth] JWT_SECRET must be at least 32 characters')
    }
    return new TextEncoder().encode(secret)
  },
  /**
   * Shared secret for service-to-service calls (e.g. service-api updating a
   * user's subscription tier). No fallback, same rationale as jwtSecret.
   */
  get internalApiKey(): string {
    return required('INTERNAL_API_KEY')
  },
  issuer: process.env.JWT_ISSUER ?? 'papyrus-auth',
  audience: process.env.JWT_AUDIENCE ?? 'papyrus-api',
  /** Short by design: revocation is handled by refusing to refresh. */
  accessTokenTtlSeconds: optionalInt('ACCESS_TOKEN_TTL_SECONDS', 15 * 60),
  refreshTokenTtlDays: optionalInt('REFRESH_TOKEN_TTL_DAYS', 30),
} as const
