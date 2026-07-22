import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { makeUser, mockAuthModule } from '../../helpers/auth.js'

vi.mock('@papyrus/auth', () => mockAuthModule())

const { authService } = await import('@papyrus/auth')
const { createApp } = await import('../../../src/app.js')
const { ACCESS_COOKIE } = await import('../../../src/utils/cookies.js')

const app = createApp()
const service = vi.mocked(authService)
const fetchMock = vi.fn()

const authedCookie = `${ACCESS_COOKIE}=token`

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  service.authenticate.mockResolvedValue(makeUser())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('POST /api/billing/checkout', () => {
  it('requires authentication', async () => {
    const res = await request(app).post('/api/billing/checkout')

    expect(res.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('forwards the identity to service-payments and returns the checkout url', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { url: 'https://stripe.example/checkout' }))

    const res = await request(app).post('/api/billing/checkout').set('Cookie', authedCookie)

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ url: 'https://stripe.example/checkout' })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      userId: 'user-1',
      email: 'user@example.com',
    })
  })
})

describe('POST /api/billing/portal', () => {
  it('returns the portal url for the signed-in user', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { url: 'https://stripe.example/portal' }))

    const res = await request(app).post('/api/billing/portal').set('Cookie', authedCookie)

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ url: 'https://stripe.example/portal' })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ email: 'user@example.com' })
  })

  it('surfaces a payments outage as 502', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    const res = await request(app).post('/api/billing/portal').set('Cookie', authedCookie)

    expect(res.status).toBe(502)
    expect(res.body.error.code).toBe('PAYMENTS_UNAVAILABLE')
  })
})

describe('POST /api/billing/reconcile', () => {
  it('rejects a sessionId that is not a Stripe checkout session id', async () => {
    const res = await request(app)
      .post('/api/billing/reconcile')
      .set('Cookie', authedCookie)
      .send({ sessionId: 'not-a-session' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reconciles and answers with the refreshed session', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))
    service.getUser.mockResolvedValue(makeUser({ typeSubscription: 'PRO' }))

    const res = await request(app)
      .post('/api/billing/reconcile')
      .set('Cookie', authedCookie)
      .send({ sessionId: 'cs_test_123' })

    expect(res.status).toBe(200)
    expect(res.body.isSubscriber).toBe(true)
    expect(service.getUser).toHaveBeenCalledWith('user-1')
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ sessionId: 'cs_test_123' })
  })
})
