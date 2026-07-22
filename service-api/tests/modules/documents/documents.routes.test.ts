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

const proCookie = `${ACCESS_COOKIE}=token`

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function lastCall(): [string, RequestInit] {
  return fetchMock.mock.calls.at(-1) as [string, RequestInit]
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  service.authenticate.mockResolvedValue(makeUser({ typeSubscription: 'PRO' }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('documents gate', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/documents')

    expect(res.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('proxies FREE users through to service-notes', async () => {
    service.authenticate.mockResolvedValue(makeUser({ typeSubscription: 'FREE' }))
    fetchMock.mockResolvedValue(jsonResponse(200, { documents: [] }))

    const res = await request(app).get('/api/documents').set('Cookie', proCookie)

    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })
})

describe('POST /api/documents', () => {
  it('creates a document and unwraps the { document } envelope', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { document: { id: 'doc-1', title: 'Hello' } }))

    const res = await request(app)
      .post('/api/documents')
      .set('Cookie', proCookie)
      .send({ title: 'Hello' })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ id: 'doc-1', title: 'Hello' })
    const [, init] = lastCall()
    expect(init.headers).toMatchObject({ 'x-user-id': 'user-1' })
  })

  it('sends no x-doc-limit header for PRO users', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { document: { id: 'doc-1' } }))

    await request(app).post('/api/documents').set('Cookie', proCookie).send({})

    const [, init] = lastCall()
    expect(init.headers).not.toHaveProperty('x-doc-limit')
  })

  it('forwards x-doc-limit: 1 for FREE users', async () => {
    service.authenticate.mockResolvedValue(makeUser({ typeSubscription: 'FREE' }))
    fetchMock.mockResolvedValue(jsonResponse(201, { document: { id: 'doc-1' } }))

    const res = await request(app).post('/api/documents').set('Cookie', proCookie).send({})

    expect(res.status).toBe(201)
    const [, init] = lastCall()
    expect(init.headers).toMatchObject({ 'x-user-id': 'user-1', 'x-doc-limit': '1' })
  })

  it('forwards DOCUMENT_LIMIT_REACHED from service-notes unchanged', async () => {
    service.authenticate.mockResolvedValue(makeUser({ typeSubscription: 'FREE' }))
    fetchMock.mockResolvedValue(
      jsonResponse(403, {
        error: { code: 'DOCUMENT_LIMIT_REACHED', message: 'Free accounts can have one document.' },
      }),
    )

    const res = await request(app).post('/api/documents').set('Cookie', proCookie).send({})

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('DOCUMENT_LIMIT_REACHED')
  })
})

describe('GET /api/documents', () => {
  it('lists the caller documents unwrapped', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { documents: [{ id: 'doc-1' }] }))

    const res = await request(app).get('/api/documents').set('Cookie', proCookie)

    expect(res.status).toBe(200)
    expect(res.body).toEqual([{ id: 'doc-1' }])
  })
})

describe('GET /api/documents/:id', () => {
  it('fetches one document and url-encodes the id', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { document: { id: 'doc a' } }))

    const res = await request(app).get('/api/documents/doc a').set('Cookie', proCookie)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ id: 'doc a' })
    const [url] = lastCall()
    expect(url).toContain('/documents/doc%20a')
  })

  it('forwards a not-found from service-notes unchanged', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, { error: { code: 'DOCUMENT_NOT_FOUND', message: 'No such document' } }),
    )

    const res = await request(app).get('/api/documents/doc-x').set('Cookie', proCookie)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('DOCUMENT_NOT_FOUND')
  })
})

describe('PATCH /api/documents/:id', () => {
  it('updates and unwraps the document', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { document: { id: 'doc-1', title: 'New' } }))

    const res = await request(app)
      .patch('/api/documents/doc-1')
      .set('Cookie', proCookie)
      .send({ title: 'New' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ id: 'doc-1', title: 'New' })
    const [, init] = lastCall()
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ title: 'New' })
  })
})

describe('DELETE /api/documents/:id', () => {
  it('answers 204 with no body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    const res = await request(app).delete('/api/documents/doc-1').set('Cookie', proCookie)

    expect(res.status).toBe(204)
    expect(res.body).toEqual({})
  })
})
