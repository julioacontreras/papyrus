import { z } from 'zod'

/**
 * Validation happens at the edge so the service never sees a shape it did not
 * ask for. Kept here rather than in @folio/auth because these are HTTP request
 * contracts — the frontend imports the same rules to validate its forms.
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

export type RegisterBody = z.infer<typeof registerSchema>
export type LoginBody = z.infer<typeof loginSchema>
