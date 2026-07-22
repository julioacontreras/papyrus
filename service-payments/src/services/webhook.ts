import type { Request, Response } from 'express'
import type Stripe from 'stripe'
import { env } from '../config/env.js'
import { stripe } from '../utils/stripe.js'
import { setSubscriptionTier } from '../utils/auth-client.js'
import { isActiveStatus } from './payments.routes.js'

/**
 * Stripe webhook: the source of truth for entitlement changes. Checkout
 * completion grants PRO; subscription updates/cancellations downgrade back to
 * FREE. Mounted with express.raw() because signature verification needs the
 * exact bytes Stripe sent.
 *
 * Tier updates are idempotent PUTs into service-auth, so Stripe's redeliveries
 * are safe without an event-dedup store.
 */
export async function stripeWebhook(req: Request, res: Response): Promise<void> {
  if (!env.stripeWebhookSecret) {
    // Refuse to process unverifiable events rather than trusting the payload.
    res.status(503).json({
      error: { code: 'WEBHOOK_NOT_CONFIGURED', message: 'STRIPE_WEBHOOK_SECRET is not set' },
    })
    return
  }

  const signature = req.headers['stripe-signature']
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(req.body, signature as string, env.stripeWebhookSecret)
  } catch {
    res.status(400).json({ error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' } })
    return
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        const userId = session.client_reference_id
        if (userId && session.mode === 'subscription' && session.payment_status === 'paid') {
          await setSubscriptionTier(userId, 'PRO')
        }
        break
      }
      case 'customer.subscription.updated': {
        const sub = event.data.object
        const userId = sub.metadata.userId
        if (userId) {
          await setSubscriptionTier(userId, isActiveStatus(sub.status) ? 'PRO' : 'FREE')
        }
        break
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object
        const userId = sub.metadata.userId
        if (userId) {
          await setSubscriptionTier(userId, 'FREE')
        }
        break
      }
      default:
        // Not subscribed to anything else; acknowledge so Stripe stops retrying.
        break
    }
    res.status(200).json({ received: true })
  } catch (error) {
    // Tell Stripe to redeliver: the tier update into service-auth failed.
    console.error('[payments] webhook handling failed', error)
    res.status(500).json({ error: { code: 'WEBHOOK_FAILED', message: 'Event processing failed' } })
  }
}
