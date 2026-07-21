import { z } from 'zod'
import { SUBSCRIPTION_TIERS } from '../shared/constants.js'

/**
 * HTTP request contracts. Kept apart from the service layer because these are
 * edge rules — the frontend imports the same shapes to validate its forms.
 */

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z
    .string()
    // Length is the control that matters; composition rules push users toward
    // predictable substitutions. 72 is bcrypt's ceiling and a sane upper bound
    // that also caps argon2 work per request.
    .min(12, 'Use at least 12 characters')
    .max(72, 'Use at most 72 characters'),
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Enter your password').max(72),
})

/**
 * Internal-only: body for PUT /internal/users/:userId/subscription. The enum
 * comes from SUBSCRIPTION_TIERS so the HTTP contract can never drift from the
 * union that the repository enforces on write.
 */
export const setSubscriptionSchema = z.object({
  typeSubscription: z.enum(SUBSCRIPTION_TIERS),
})

export type RegisterBody = z.infer<typeof registerSchema>
export type LoginBody = z.infer<typeof loginSchema>
export type SetSubscriptionBody = z.infer<typeof setSubscriptionSchema>
