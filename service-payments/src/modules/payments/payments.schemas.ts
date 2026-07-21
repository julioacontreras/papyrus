import { z } from 'zod'

// Amounts are in the currency's smallest unit (cents), as Stripe expects.
// Stripe's own ceiling is 8 digits for most currencies; the min guards against
// zero/negative charges and sub-minimum amounts are rejected by Stripe itself.
const amount = z
  .number({ required_error: 'amount is required' })
  .int('amount must be an integer amount in cents')
  .min(1, 'amount must be at least 1')
  .max(99_999_999, 'amount exceeds the maximum chargeable amount')

const currency = z
  .string()
  .length(3, 'currency must be a 3-letter ISO code')
  .toLowerCase()
  .default('usd')

export const createIntentSchema = z.object({
  amount,
  currency,
  description: z.string().max(500).optional(),
})

export const chargeSchema = z.object({
  amount,
  currency,
  // A payment method id produced by Stripe.js on the frontend (pm_...), or a
  // Stripe test method like "pm_card_visa". Raw card numbers never touch this
  // service — that is what keeps it out of PCI scope.
  paymentMethodId: z
    .string({ required_error: 'paymentMethodId is required' })
    .regex(/^pm_[A-Za-z0-9_]+$/, 'paymentMethodId must be a Stripe payment method id (pm_...)'),
  description: z.string().max(500).optional(),
})

export type CreateIntentInput = z.infer<typeof createIntentSchema>
export type ChargeInput = z.infer<typeof chargeSchema>
