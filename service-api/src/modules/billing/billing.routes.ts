import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import { authService } from '@papyrus/auth'
import { currentUser, requireAuth } from '../../middleware/require-auth.js'
import { validate } from '../../middleware/validate.js'
import { toSession } from '../auth/session.js'
import { callPayments } from './payments.client.js'
import { reconcileSchema } from './billing.schemas.js'
import type { ReconcileInput } from './billing.schemas.js'

/**
 * Billing endpoints as the frontend sees them, mounted under /api/billing.
 * The gateway contributes exactly one thing: identity. It resolves the cookie
 * to a user and forwards id/email to service-payments, which talks to Stripe
 * and knows nothing about sessions. Entitlement flows back the other way —
 * Stripe webhook -> service-payments -> service-auth's cached tier — so none
 * of these handlers ever decide who is PRO.
 *
 *   POST /api/billing/checkout   201  { url }   Stripe Checkout (subscription)
 *   POST /api/billing/portal     201  { url }   Stripe billing portal
 *   POST /api/billing/reconcile  200  Session   webhook-late fallback
 */
export const billingRouter: Router = Router()

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

billingRouter.use(requireAuth)

billingRouter.post(
  '/checkout',
  handle(async (req, res) => {
    const user = currentUser(req)
    const { url } = await callPayments<{ url: string }>('/api/payments/checkout', {
      userId: user.id,
      email: user.email,
    })
    res.status(201).json({ url })
  }),
)

billingRouter.post(
  '/portal',
  handle(async (req, res) => {
    const user = currentUser(req)
    const { url } = await callPayments<{ url: string }>('/api/payments/portal', {
      email: user.email,
    })
    res.status(201).json({ url })
  }),
)

billingRouter.post(
  '/reconcile',
  validate(reconcileSchema),
  handle(async (req, res) => {
    const user = currentUser(req)
    const { sessionId } = req.body as ReconcileInput
    // service-payments checks the session against Stripe and, if it is really
    // paid, updates the cached tier in service-auth. The response the frontend
    // wants is simply the refreshed session, re-read after that side effect.
    await callPayments('/api/payments/reconcile', { sessionId })
    const refreshed = await authService.getUser(user.id)
    res.status(200).json(toSession(refreshed))
  }),
)
