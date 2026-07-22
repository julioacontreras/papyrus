import { describe, expect, it } from 'vitest'
import Stripe from 'stripe'
import { stripe } from '../src/utils/stripe.js'

describe('stripe client', () => {
  it('exports a configured Stripe instance', () => {
    expect(stripe).toBeInstanceOf(Stripe)
  })
})
