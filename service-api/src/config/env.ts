import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'

// Resolved from this file rather than from process.cwd(): the server is
// started from the repo root as often as from service-api/, and a cwd-relative
// path silently loads nothing in the first case.
// Loaded before anything imports @folio/auth, whose config reads process.env
// at module scope and throws on a missing JWT_SECRET.
const serviceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
loadEnv({ path: resolve(serviceRoot, '.env.local') })

function optionalInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`[api] ${name} must be a positive integer, got: ${raw}`)
  }
  return parsed
}

export const env = {
  port: optionalInt('PORT', 6000),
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
  /**
   * Dev-only CORS origin for the frontend dev server. In production the
   * frontend is served behind the same origin, so CORS stays off there.
   */
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  /** service-payments standalone server; billing routes proxy through it. */
  paymentsServiceUrl: process.env.PAYMENTS_SERVICE_URL ?? 'http://localhost:6030',
  /** service-notes standalone server; documents routes proxy through it. */
  notesServiceUrl: process.env.NOTES_SERVICE_URL ?? 'http://localhost:6020',
  /** service-analytics standalone server; events routes proxy through it. */
  analyticsServiceUrl: process.env.ANALYTICS_SERVICE_URL ?? 'http://localhost:6040',
} as const
