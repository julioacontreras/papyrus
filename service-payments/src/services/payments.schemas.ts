import { z } from 'zod'

// The gateway (service-api) authenticates the browser and forwards the user's
// identity here; this service never sees cookies. Amount/currency are gone on
// purpose: the price of the subscription lives in Stripe (STRIPE_PRICE_ID),
// never in the request.
const userId = z
  .string({ required_error: 'userId is required' })
  .min(1, 'userId is required')
  .max(64)

export const checkoutSchema = z.object({
  userId,
  // Pre-fills the Checkout email field and is how the customer is found again
  // for the billing portal.
  email: z.string({ required_error: 'email is required' }).email('email must be valid'),
})

export const portalSchema = z.object({
  email: z.string({ required_error: 'email is required' }).email('email must be valid'),
})

export const reconcileSchema = z.object({
  // The Checkout session id from the success redirect (?session_id=cs_...).
  sessionId: z
    .string({ required_error: 'sessionId is required' })
    .regex(/^cs_[A-Za-z0-9_]+$/, 'sessionId must be a Stripe checkout session id (cs_...)'),
})

export type CheckoutInput = z.infer<typeof checkoutSchema>
export type PortalInput = z.infer<typeof portalSchema>
export type ReconcileInput = z.infer<typeof reconcileSchema>
