import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'

const { constructEventMock, setSubscriptionTierMock, envMock } = vi.hoisted(() => ({
  constructEventMock: vi.fn(),
  setSubscriptionTierMock: vi.fn(),
  envMock: {
    port: 6030,
    nodeEnv: 'test',
    isProduction: false,
    stripeSecretKey: 'sk_test_dummy',
    stripePriceId: 'price_test_dummy',
    stripeWebhookSecret: 'whsec_test_dummy',
    frontendUrl: 'http://frontend.test',
    authServiceUrl: 'http://auth.test',
    internalApiKey: 'test-internal-key',
  },
}))

vi.mock('../src/config/env.js', () => ({ env: envMock }))
vi.mock('../src/utils/stripe.js', () => ({
  stripe: { webhooks: { constructEvent: constructEventMock } },
}))
vi.mock('../src/utils/auth-client.js', () => ({ setSubscriptionTier: setSubscriptionTierMock }))

const { createApp } = await import('../src/app.js')
const app = createApp()

function postWebhook(payload: object) {
  return request(app)
    .post('/api/payments/webhook')
    .set('stripe-signature', 'sig_test')
    .set('content-type', 'application/json')
    .send(JSON.stringify(payload))
}

beforeEach(() => {
  vi.clearAllMocks()
  envMock.stripeWebhookSecret = 'whsec_test_dummy'
})

describe('stripeWebhook', () => {
  it('refuses to process events when the webhook secret is not configured', async () => {
    envMock.stripeWebhookSecret = ''

    const res = await postWebhook({ type: 'checkout.session.completed' })

    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('WEBHOOK_NOT_CONFIGURED')
    expect(constructEventMock).not.toHaveBeenCalled()
  })

  it('rejects events whose signature does not verify', async () => {
    constructEventMock.mockImplementation(() => {
      throw new Error('bad signature')
    })

    const res = await postWebhook({ type: 'checkout.session.completed' })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('INVALID_SIGNATURE')
  })

  it('grants PRO on a paid subscription checkout completion', async () => {
    constructEventMock.mockReturnValue({
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: 'user-1',
          mode: 'subscription',
          payment_status: 'paid',
        },
      },
    })

    const res = await postWebhook({})

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ received: true })
    expect(setSubscriptionTierMock).toHaveBeenCalledWith('user-1', 'PRO')
  })

  it('ignores checkout completions that are not paid subscription sessions', async () => {
    constructEventMock.mockReturnValue({
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: 'user-1',
          mode: 'payment',
          payment_status: 'paid',
        },
      },
    })

    const res = await postWebhook({})

    expect(res.status).toBe(200)
    expect(setSubscriptionTierMock).not.toHaveBeenCalled()
  })

  it('maps subscription updates to PRO while active and FREE otherwise', async () => {
    constructEventMock.mockReturnValue({
      type: 'customer.subscription.updated',
      data: { object: { status: 'trialing', metadata: { userId: 'user-1' } } },
    })
    await postWebhook({})
    expect(setSubscriptionTierMock).toHaveBeenCalledWith('user-1', 'PRO')

    constructEventMock.mockReturnValue({
      type: 'customer.subscription.updated',
      data: { object: { status: 'canceled', metadata: { userId: 'user-1' } } },
    })
    await postWebhook({})
    expect(setSubscriptionTierMock).toHaveBeenCalledWith('user-1', 'FREE')
  })

  it('skips subscription updates without a userId in metadata', async () => {
    constructEventMock.mockReturnValue({
      type: 'customer.subscription.updated',
      data: { object: { status: 'active', metadata: {} } },
    })

    const res = await postWebhook({})

    expect(res.status).toBe(200)
    expect(setSubscriptionTierMock).not.toHaveBeenCalled()
  })

  it('downgrades to FREE when a subscription is deleted', async () => {
    constructEventMock.mockReturnValue({
      type: 'customer.subscription.deleted',
      data: { object: { metadata: { userId: 'user-1' } } },
    })

    const res = await postWebhook({})

    expect(res.status).toBe(200)
    expect(setSubscriptionTierMock).toHaveBeenCalledWith('user-1', 'FREE')
  })

  it('acknowledges event types it is not interested in', async () => {
    constructEventMock.mockReturnValue({ type: 'invoice.created', data: { object: {} } })

    const res = await postWebhook({})

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ received: true })
    expect(setSubscriptionTierMock).not.toHaveBeenCalled()
  })

  it('returns 500 so Stripe redelivers when the tier update fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    constructEventMock.mockReturnValue({
      type: 'customer.subscription.deleted',
      data: { object: { metadata: { userId: 'user-1' } } },
    })
    setSubscriptionTierMock.mockRejectedValue(new Error('auth service down'))

    const res = await postWebhook({})

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('WEBHOOK_FAILED')
    errorSpy.mockRestore()
  })
})
