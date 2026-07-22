import { env } from '../config/env.js'

export type SubscriptionTier = 'FREE' | 'PRO'

/**
 * Pushes the subscription tier into service-auth, which caches it on the user
 * row (PUT /internal/users/:userId/subscription, guarded by x-internal-key).
 * The PUT is idempotent, so webhook retries that re-send the same tier are
 * harmless.
 */
export async function setSubscriptionTier(userId: string, tier: SubscriptionTier): Promise<void> {
  const url = `${env.authServiceUrl}/internal/users/${encodeURIComponent(userId)}/subscription`
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-key': env.internalApiKey,
    },
    body: JSON.stringify({ typeSubscription: tier }),
  })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`[payments] service-auth rejected tier update (${response.status}): ${body}`)
  }
}
