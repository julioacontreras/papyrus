import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'

// Resolved from this file rather than from process.cwd(): the server is
// started from the repo root as often as from service-payments/, and a
// cwd-relative path silently loads nothing in the first case.
const serviceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
loadEnv({ path: resolve(serviceRoot, '.env.local') })

function optionalInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`[payments] ${name} must be a positive integer, got: ${raw}`)
  }
  return parsed
}

function required(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`[payments] missing required environment variable ${name}`)
  }
  return value
}

export const env = {
  port: optionalInt('PORT', 6030),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  stripeSecretKey: required('STRIPE_SECRET_KEY'),
  // The recurring price the checkout subscribes to (price_..., created in the
  // Stripe dashboard with a monthly/yearly recurrence).
  stripePriceId: required('STRIPE_PRICE_ID'),
  // Signing secret for the webhook endpoint (whsec_...). Optional so the
  // service can boot without it in dev; the webhook route refuses to run
  // unverified instead.
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
  // Where Stripe Checkout sends the browser back to after payment/cancel.
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:7001',
  // service-auth caches the subscription tier on the user; webhook/reconcile
  // push tier changes there through its /internal API.
  authServiceUrl: process.env.AUTH_SERVICE_URL ?? 'http://localhost:6010',
  // Shared secret for /internal/* calls — must match service-auth/.env.local.
  internalApiKey: required('INTERNAL_API_KEY'),
} as const
