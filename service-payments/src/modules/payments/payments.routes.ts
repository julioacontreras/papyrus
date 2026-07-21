import { Router } from 'express'
import type Stripe from 'stripe'
import { stripe } from '../../lib/stripe.js'
import { validate } from '../../middleware/validate.js'
import { HttpError } from '../../utils/http-error.js'
import { chargeSchema, createIntentSchema } from './payments.schemas.js'
import type { ChargeInput, CreateIntentInput } from './payments.schemas.js'

export const paymentsRouter = Router()

/** The subset of a PaymentIntent the frontend needs; Stripe's full object is huge. */
function toPayment(intent: Stripe.PaymentIntent) {
  return {
    id: intent.id,
    status: intent.status,
    amount: intent.amount,
    currency: intent.currency,
    description: intent.description,
    createdAt: new Date(intent.created * 1000).toISOString(),
  }
}

/**
 * Flow A (recommended): create a PaymentIntent and return its clientSecret.
 * The frontend collects the card with Stripe Elements and confirms with
 * stripe.confirmCardPayment(clientSecret), so card data never hits our server.
 */
paymentsRouter.post('/intent', validate(createIntentSchema), async (req, res, next) => {
  try {
    const { amount, currency, description } = req.body as CreateIntentInput
    const intent = await stripe.paymentIntents.create({
      amount,
      currency,
      description,
      automatic_payment_methods: { enabled: true },
    })
    res.status(201).json({ payment: toPayment(intent), clientSecret: intent.client_secret })
  } catch (error) {
    next(error)
  }
})

/**
 * Flow B (server-side confirm): charge a card in one call given a payment
 * method id from Stripe.js (or a test method like pm_card_visa). Redirects are
 * disabled because there is no browser in this flow to follow them.
 */
paymentsRouter.post('/charge', validate(chargeSchema), async (req, res, next) => {
  try {
    const { amount, currency, paymentMethodId, description } = req.body as ChargeInput
    const intent = await stripe.paymentIntents.create({
      amount,
      currency,
      description,
      payment_method: paymentMethodId,
      confirm: true,
      automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
    })
    res.status(201).json({ payment: toPayment(intent) })
  } catch (error) {
    next(error)
  }
})

/** Check the status of a payment (succeeded, requires_action, canceled, ...). */
paymentsRouter.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    if (!/^pi_[A-Za-z0-9_]+$/.test(id)) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'id must be a Stripe payment intent id (pi_...)')
    }
    const intent = await stripe.paymentIntents.retrieve(id)
    res.status(200).json({ payment: toPayment(intent) })
  } catch (error) {
    next(error)
  }
})
