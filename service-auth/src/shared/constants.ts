/**
 * Tokens live in httpOnly cookies, never in a body the frontend could store
 * in localStorage. These names are part of the HTTP contract with clients.
 */
export const ACCESS_COOKIE = 'at'
export const REFRESH_COOKIE = 'rt'

/** Scoped to the refresh endpoint: the browser will not attach it elsewhere. */
export const REFRESH_COOKIE_PATH = '/auth/refresh'

/**
 * SQLite has no enums in Prisma, so the column is a String and this union is
 * where the constraint actually lives. Everything that writes the column goes
 * through a value of this type; everything that reads it goes through
 * `parseSubscriptionTier`, so an unexpected string can never propagate as a
 * silently-trusted tier.
 */
export const SUBSCRIPTION_TIERS = ['FREE', 'PRO'] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number]

export function isSubscriptionTier(value: unknown): value is SubscriptionTier {
  return typeof value === 'string' && (SUBSCRIPTION_TIERS as readonly string[]).includes(value)
}
