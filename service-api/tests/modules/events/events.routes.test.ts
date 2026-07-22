import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { makeUser, mockAuthModule } from '../../helpers/auth.js'

vi.mock('@folio/auth', () => mockAuthModule())

const { authService } = await import('@folio/auth')
const { createApp } = await import('../../../src/app.js')
const { ACCESS_COOKIE } = await import('../../../src/utils/cookies.js')

const app = createApp()
const service = vi.mocked(authService)
const fetchMock = vi.fn()

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function sentBody(): Record<string, unknown> {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return JSON.parse(init.body as string) as Record<string, unknown>
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockResolvedValue(jsonResponse(201, { event: { id: 'evt-1' } }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('POST /api/events', () => {
  it('stores an anonymous event when no cookie is present', async () => {
    const res = await request(app).post('/api/events').send({ event: 'landing_viewed' })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ event: { id: 'evt-1' } })
    expect(sentBody()).toEqual({ event: 'landing_viewed' })
    expect(service.authenticate).not.toHaveBeenCalled()
  })

  it('attaches the user id when the access cookie resolves', async () => {
    service.authenticate.mockResolvedValue(makeUser({ id: 'user-9' }))

    const res = await request(app)
      .post('/api/events')
      .set('Cookie', `${ACCESS_COOKIE}=token`)
      .send({ event: 'cta_clicked', props: { plan: 'pro' } })

    expect(res.status).toBe(201)
    expect(sentBody()).toEqual({
      event: 'cta_clicked',
      props: { plan: 'pro' },
      userId: 'user-9',
    })
  })

  it('stores the event anonymously when authentication blows up', async () => {
    service.authenticate.mockRejectedValue(new Error('auth is down'))

    const res = await request(app)
      .post('/api/events')
      .set('Cookie', `${ACCESS_COOKIE}=broken-token`)
      .send({ event: 'landing_viewed' })

    expect(res.status).toBe(201)
    expect(sentBody()).toEqual({ event: 'landing_viewed' })
  })

  it('rejects an empty event name with 422', async () => {
    const res = await request(app).post('/api/events').send({ event: '   ' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects unknown extra fields — the schema is strict', async () => {
    const res = await request(app)
      .post('/api/events')
      .send({ event: 'landing_viewed', sneaky: true })

    expect(res.status).toBe(422)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
