import { z } from 'zod'

/*
 * The API contract, owned by the frontend until the services exist.
 * These schemas are the single source of truth for both the HTTP client and
 * the in-memory mock backend, so the mock can never drift from the types the
 * UI compiles against. When service-auth / service-api / service-payments land
 * this file moves to a shared package and the services validate against it too.
 */

export const subscriptionStatusSchema = z.enum([
  'active',
  'trialing',
  'past_due',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'unpaid',
  'paused',
])
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>

export const subscriptionSchema = z.object({
  status: subscriptionStatusSchema,
  priceId: z.string().nullable(),
  currentPeriodEnd: z.string().nullable(),
  cancelAtPeriodEnd: z.boolean(),
})
export type Subscription = z.infer<typeof subscriptionSchema>

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  createdAt: z.string(),
})
export type User = z.infer<typeof userSchema>

/** Response of `GET /auth/me`: identity plus the server's verdict on access. */
export const sessionSchema = z.object({
  user: userSchema,
  subscription: subscriptionSchema.nullable(),
  /** Authoritative. The server decides; the client only renders it. */
  isSubscriber: z.boolean(),
})
export type Session = z.infer<typeof sessionSchema>

export const documentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.string(),
})
export type DocumentSummary = z.infer<typeof documentSummarySchema>

export const documentSchema = documentSummarySchema.extend({
  /** TipTap JSON serialized as a string — SQLite has no native JSON column. */
  contentJson: z.string(),
  createdAt: z.string(),
})
export type Doc = z.infer<typeof documentSchema>

// —— Request payloads ————————————————————————————————————————————————

export const credentialsSchema = z.object({
  email: z.email('Enter a valid email address.'),
  // Mirrors service-api's register schema: 12–72 chars (72 is bcrypt's ceiling).
  password: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .max(72, 'That password is too long.'),
})
export type Credentials = z.infer<typeof credentialsSchema>

/** Login only checks presence — the server is the authority on correctness. */
export const loginCredentialsSchema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(72),
})

export const documentPatchSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    contentJson: z.string().optional(),
  })
  .refine((v) => v.title !== undefined || v.contentJson !== undefined, {
    message: 'Nothing to update.',
  })
export type DocumentPatch = z.infer<typeof documentPatchSchema>

/** Funnel events the web surface emits; the rest originate server-side. */
export type AnalyticsEvent = 'landing_viewed' | 'cta_clicked'
