import { Router } from 'express'
import type Stripe from 'stripe'
import { env } from '../config/env.js'
import { stripe } from '../utils/stripe.js'
import { setSubscriptionTier } from '../utils/auth-client.js'
import { validate } from '../middleware/validate.js'
import { HttpError } from '../utils/http-error.js'
import { checkoutSchema, portalSchema, reconcileSchema } from './payments.schemas.js'
import type { CheckoutInput, PortalInput, ReconcileInput } from './payments.schemas.js'

export const paymentsRouter = Router()

/** Statuses under which the user is entitled to PRO features. */
export function isActiveStatus(status: Stripe.Subscription.Status): boolean {
  return status === 'active' || status === 'trialing'
}

/**
 * Start a subscription: create a Checkout Session in subscription mode and
 * send the browser to Stripe's hosted page. Card data never touches us; the
 * price comes from config, never from the client. The userId rides along as
 * client_reference_id (on the session) and metadata (on the subscription) so
 * the webhook can map Stripe events back to our user.
 */
paymentsRouter.post('/checkout', validate(checkoutSchema), async (req, res, next) => {
  try {
    const { userId, email } = req.body as CheckoutInput
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: env.stripePriceId, quantity: 1 }],
      client_reference_id: userId,
      customer_email: email,
      subscription_data: { metadata: { userId } },
      success_url: `${env.frontendUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.frontendUrl}/app`,
    })
    if (!session.url) {
      throw new HttpError(502, 'STRIPE_ERROR', 'Stripe did not return a checkout URL')
    }
    res.status(201).json({ url: session.url })
  } catch (error) {
    next(error)
  }
})

/**
 * Billing portal: where the user updates the card, downloads invoices or
 * cancels. Cancellations come back to us as customer.subscription.* webhooks.
 */
paymentsRouter.post('/portal', validate(portalSchema), async (req, res, next) => {
  try {
    const { email } = req.body as PortalInput
    const customers = await stripe.customers.list({ email, limit: 1 })
    const customer = customers.data[0]
    if (!customer) {
      throw new HttpError(404, 'NO_CUSTOMER', 'No Stripe customer exists for this user yet')
    }
    const portal = await stripe.billingPortal.sessions.create({
      customer: customer.id,
      return_url: `${env.frontendUrl}/app`,
    })
    res.status(201).json({ url: portal.url })
  } catch (error) {
    next(error)
  }
})

/**
 * Webhook fallback for the success page: when the webhook is late, the client
 * hands us its session_id and we ask Stripe directly. Entitlement still comes
 * from Stripe's answer — the client only names the session, it proves nothing.
 */
paymentsRouter.post('/reconcile', validate(reconcileSchema), async (req, res, next) => {
  try {
    const { sessionId } = req.body as ReconcileInput
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['subscription'],
    })
    const userId = session.client_reference_id
    if (!userId) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'Checkout session has no user attached')
    }
    const subscription = session.subscription as Stripe.Subscription | null
    const active =
      session.payment_status === 'paid' && !!subscription && isActiveStatus(subscription.status)
    if (active) {
      await setSubscriptionTier(userId, 'PRO')
    }
    res.status(200).json({
      userId,
      tier: active ? 'PRO' : 'FREE',
      subscriptionStatus: subscription?.status ?? null,
    })
  } catch (error) {
    next(error)
  }
})

/** Current state of a subscription as Stripe sees it (sub_...). */
paymentsRouter.get('/subscription/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    if (!/^sub_[A-Za-z0-9_]+$/.test(id)) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'id must be a Stripe subscription id (sub_...)')
    }
    const sub = await stripe.subscriptions.retrieve(id)
    res.status(200).json({
      subscription: {
        id: sub.id,
        status: sub.status,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        currentPeriodEnd: new Date(sub.current_period_end * 1000).toISOString(),
        userId: sub.metadata.userId ?? null,
      },
    })
  } catch (error) {
    next(error)
  }
})
