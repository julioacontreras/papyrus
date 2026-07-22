import { describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { mockAuthModule } from './helpers/auth.js'

vi.mock('@papyrus/auth', () => mockAuthModule())

const { createApp } = await import('../src/app.js')

const app = createApp()

describe('createApp', () => {
  it('answers the health check', async () => {
    const res = await request(app).get('/health')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', service: 'service-api' })
  })

  it('hides the x-powered-by header and sets helmet defaults', async () => {
    const res = await request(app).get('/health')

    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it('answers 404 NOT_FOUND for unknown routes', async () => {
    const res = await request(app).get('/api/nope')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  it('rejects oversized bodies on non-document routes at 32kb', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'x@x.com', blob: 'a'.repeat(64 * 1024) }))

    // The body-parser 413 is not an HttpError, so the generic handler answers.
    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('INTERNAL_ERROR')
  })
})
