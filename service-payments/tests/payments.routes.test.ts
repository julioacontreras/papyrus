import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'

const { stripeMock, setSubscriptionTierMock } = vi.hoisted(() => ({
  stripeMock: {
    checkout: {
      sessions: {
        create: vi.fn(),
        retrieve: vi.fn(),
      },
    },
    customers: { list: vi.fn() },
    billingPortal: { sessions: { create: vi.fn() } },
    subscriptions: { retrieve: vi.fn() },
    webhooks: { constructEvent: vi.fn() },
  },
  setSubscriptionTierMock: vi.fn(),
}))

vi.mock('../src/utils/stripe.js', () => ({ stripe: stripeMock }))
vi.mock('../src/utils/auth-client.js', () => ({ setSubscriptionTier: setSubscriptionTierMock }))

const { createApp } = await import('../src/app.js')
const { isActiveStatus } = await import('../src/services/payments.routes.js')
const app = createApp()

beforeEach(() => {
  vi.clearAllMocks()
})

describe('isActiveStatus', () => {
  it('treats active and trialing as entitled', () => {
    expect(isActiveStatus('active')).toBe(true)
    expect(isActiveStatus('trialing')).toBe(true)
  })

  it('treats every other status as not entitled', () => {
    expect(isActiveStatus('canceled')).toBe(false)
    expect(isActiveStatus('past_due')).toBe(false)
    expect(isActiveStatus('incomplete')).toBe(false)
  })
})

describe('POST /api/payments/checkout', () => {
  const body = { userId: 'user-1', email: 'user@example.com' }

  it('creates a checkout session and returns its url', async () => {
    stripeMock.checkout.sessions.create.mockResolvedValue({ url: 'https://stripe.test/session' })

    const res = await request(app).post('/api/payments/checkout').send(body)

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ url: 'https://stripe.test/session' })
    expect(stripeMock.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'subscription',
        client_reference_id: 'user-1',
        customer_email: 'user@example.com',
        subscription_data: { metadata: { userId: 'user-1' } },
      }),
    )
  })

  it('returns 502 when Stripe returns a session without url', async () => {
    stripeMock.checkout.sessions.create.mockResolvedValue({ url: null })

    const res = await request(app).post('/api/payments/checkout').send(body)

    expect(res.status).toBe(502)
    expect(res.body.error.code).toBe('STRIPE_ERROR')
  })

  it('rejects a missing userId with 422', async () => {
    const res = await request(app).post('/api/payments/checkout').send({ email: body.email })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled()
  })

  it('rejects an invalid email with 422', async () => {
    const res = await request(app)
      .post('/api/payments/checkout')
      .send({ userId: 'user-1', email: 'not-an-email' })

    expect(res.status).toBe(422)
    expect(res.body.error.message).toBe('email must be valid')
  })
})

describe('POST /api/payments/portal', () => {
  it('creates a billing portal session for an existing customer', async () => {
    stripeMock.customers.list.mockResolvedValue({ data: [{ id: 'cus_1' }] })
    stripeMock.billingPortal.sessions.create.mockResolvedValue({ url: 'https://stripe.test/portal' })

    const res = await request(app)
      .post('/api/payments/portal')
      .send({ email: 'user@example.com' })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ url: 'https://stripe.test/portal' })
    expect(stripeMock.billingPortal.sessions.create).toHaveBeenCalledWith({
      customer: 'cus_1',
      return_url: 'http://frontend.test/app',
    })
  })

  it('returns 404 when no Stripe customer exists for the email', async () => {
    stripeMock.customers.list.mockResolvedValue({ data: [] })

    const res = await request(app)
      .post('/api/payments/portal')
      .send({ email: 'user@example.com' })

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NO_CUSTOMER')
  })

  it('rejects an invalid email with 422', async () => {
    const res = await request(app).post('/api/payments/portal').send({ email: 'nope' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('POST /api/payments/reconcile', () => {
  it('grants PRO when the session is paid and the subscription is active', async () => {
    stripeMock.checkout.sessions.retrieve.mockResolvedValue({
      client_reference_id: 'user-1',
      payment_status: 'paid',
      subscription: { status: 'active' },
    })

    const res = await request(app)
      .post('/api/payments/reconcile')
      .send({ sessionId: 'cs_test_123' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ userId: 'user-1', tier: 'PRO', subscriptionStatus: 'active' })
    expect(setSubscriptionTierMock).toHaveBeenCalledWith('user-1', 'PRO')
  })

  it('reports FREE without touching service-auth when the session is unpaid', async () => {
    stripeMock.checkout.sessions.retrieve.mockResolvedValue({
      client_reference_id: 'user-1',
      payment_status: 'unpaid',
      subscription: null,
    })

    const res = await request(app)
      .post('/api/payments/reconcile')
      .send({ sessionId: 'cs_test_123' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ userId: 'user-1', tier: 'FREE', subscriptionStatus: null })
    expect(setSubscriptionTierMock).not.toHaveBeenCalled()
  })

  it('reports FREE when the subscription is not in an active status', async () => {
    stripeMock.checkout.sessions.retrieve.mockResolvedValue({
      client_reference_id: 'user-1',
      payment_status: 'paid',
      subscription: { status: 'past_due' },
    })

    const res = await request(app)
      .post('/api/payments/reconcile')
      .send({ sessionId: 'cs_test_123' })

    expect(res.status).toBe(200)
    expect(res.body.tier).toBe('FREE')
    expect(setSubscriptionTierMock).not.toHaveBeenCalled()
  })

  it('returns 422 when the session has no user attached', async () => {
    stripeMock.checkout.sessions.retrieve.mockResolvedValue({
      client_reference_id: null,
      payment_status: 'paid',
      subscription: { status: 'active' },
    })

    const res = await request(app)
      .post('/api/payments/reconcile')
      .send({ sessionId: 'cs_test_123' })

    expect(res.status).toBe(422)
    expect(res.body.error.message).toBe('Checkout session has no user attached')
  })

  it('rejects a sessionId that is not a checkout session id', async () => {
    const res = await request(app)
      .post('/api/payments/reconcile')
      .send({ sessionId: 'sub_123' })

    expect(res.status).toBe(422)
    expect(stripeMock.checkout.sessions.retrieve).not.toHaveBeenCalled()
  })
})

describe('GET /api/payments/subscription/:id', () => {
  it('returns the mapped subscription', async () => {
    stripeMock.subscriptions.retrieve.mockResolvedValue({
      id: 'sub_123',
      status: 'active',
      cancel_at_period_end: false,
      current_period_end: 1_800_000_000,
      metadata: { userId: 'user-1' },
    })

    const res = await request(app).get('/api/payments/subscription/sub_123')

    expect(res.status).toBe(200)
    expect(res.body.subscription).toEqual({
      id: 'sub_123',
      status: 'active',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: new Date(1_800_000_000 * 1000).toISOString(),
      userId: 'user-1',
    })
  })

  it('returns null userId when the subscription has no metadata userId', async () => {
    stripeMock.subscriptions.retrieve.mockResolvedValue({
      id: 'sub_123',
      status: 'canceled',
      cancel_at_period_end: true,
      current_period_end: 1_800_000_000,
      metadata: {},
    })

    const res = await request(app).get('/api/payments/subscription/sub_123')

    expect(res.status).toBe(200)
    expect(res.body.subscription.userId).toBeNull()
  })

  it('rejects ids that are not Stripe subscription ids', async () => {
    const res = await request(app).get('/api/payments/subscription/cus_123')

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(stripeMock.subscriptions.retrieve).not.toHaveBeenCalled()
  })

  it('maps unexpected Stripe failures through the error handler', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stripeMock.subscriptions.retrieve.mockRejectedValue(new Error('boom'))

    const res = await request(app).get('/api/payments/subscription/sub_123')
    errorSpy.mockRestore()

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('INTERNAL_ERROR')
  })
})
