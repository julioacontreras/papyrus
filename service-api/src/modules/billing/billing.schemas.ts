import { z } from 'zod'

export const reconcileSchema = z.object({
  // The Checkout session id the success page got back from Stripe's redirect.
  sessionId: z
    .string({ required_error: 'sessionId is required' })
    .regex(/^cs_[A-Za-z0-9_]+$/, 'sessionId must be a Stripe checkout session id (cs_...)'),
})

export type ReconcileInput = z.infer<typeof reconcileSchema>
