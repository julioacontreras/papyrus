import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * HTTP-level tests: the real app, routes, controllers, middlewares, and
 * service logic, with only the persistence layer replaced by an in-memory
 * fake that mirrors the repository's semantics — every operation is scoped
 * by userId, so another user's document is indistinguishable from a missing
 * one.
 */

const state = vi.hoisted(() => {
  interface StoredDocument {
    id: string
    userId: string
    title: string
    contentJson: string
    createdAt: Date
    updatedAt: Date
  }
  return {
    documents: new Map<string, StoredDocument>(),
  }
})

vi.mock('../../src/repositories/document.repository.js', () => ({
  documentRepository: {
    async create(input: { userId: string; title?: string; contentJson?: string }) {
      const now = new Date()
      const doc = {
        id: crypto.randomUUID(),
        userId: input.userId,
        title: input.title ?? 'Untitled',
        contentJson: input.contentJson ?? '{"type":"doc","content":[]}',
        createdAt: now,
        updatedAt: now,
      }
      state.documents.set(doc.id, doc)
      return doc
    },
    async countByUser(userId: string) {
      return [...state.documents.values()].filter((doc) => doc.userId === userId).length
    },
    async findByIdForUser(id: string, userId: string) {
      const doc = state.documents.get(id)
      return doc && doc.userId === userId ? doc : null
    },
    async listByUser(userId: string) {
      return [...state.documents.values()]
        .filter((doc) => doc.userId === userId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }))
    },
    async updateForUser(
      id: string,
      userId: string,
      input: { title?: string; contentJson?: string },
    ) {
      const doc = state.documents.get(id)
      if (!doc || doc.userId !== userId) return null
      if (input.title !== undefined) doc.title = input.title
      if (input.contentJson !== undefined) doc.contentJson = input.contentJson
      doc.updatedAt = new Date()
      return doc
    },
    async deleteForUser(id: string, userId: string) {
      const doc = state.documents.get(id)
      if (!doc || doc.userId !== userId) return false
      state.documents.delete(id)
      return true
    },
  },
}))

const { createApp } = await import('../../src/app.js')

let server: Server
let baseUrl: string

beforeAll(async () => {
  const app = createApp()
  server = app.listen(0)
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const { port } = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

beforeEach(() => {
  state.documents.clear()
})

function request(
  method: string,
  path: string,
  options: { userId?: string; body?: unknown; docLimit?: string } = {},
): Promise<globalThis.Response> {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(options.userId !== undefined && { 'x-user-id': options.userId }),
      ...(options.docLimit !== undefined && { 'x-doc-limit': options.docLimit }),
    },
    ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
  })
}

describe('GET /health', () => {
  it('answers 200 without authentication', async () => {
    const res = await fetch(`${baseUrl}/health`)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ status: 'ok', service: 'service-notes' })
  })
})

describe('authentication', () => {
  it('rejects requests without the identity header', async () => {
    const res = await request('GET', '/documents')
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.error.code).toBe('UNAUTHENTICATED')
  })
})

describe('POST /documents', () => {
  it('creates a blank document from an empty body', async () => {
    const res = await request('POST', '/documents', { userId: 'user-1', body: {} })
    expect(res.status).toBe(201)
    const { document } = await res.json()
    expect(document.id).toBeTruthy()
    expect(document.title).toBe('Untitled')
    expect(document).not.toHaveProperty('userId')
  })

  it('creates a document with the given title and content', async () => {
    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: { title: 'Plan', contentJson: '{"type":"doc"}' },
    })
    expect(res.status).toBe(201)
    const { document } = await res.json()
    expect(document.title).toBe('Plan')
    expect(document.contentJson).toBe('{"type":"doc"}')
  })

  it('rejects an invalid body with 422', async () => {
    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: { title: '   ' },
    })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects unknown fields with 422', async () => {
    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: { ownerId: 'someone-else' },
    })
    expect(res.status).toBe(422)
  })
})

describe('POST /documents with x-doc-limit', () => {
  it('creates while the caller is under the limit', async () => {
    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: {},
      docLimit: '1',
    })
    expect(res.status).toBe(201)
  })

  it('answers 403 DOCUMENT_LIMIT_REACHED at the limit', async () => {
    await request('POST', '/documents', { userId: 'user-1', body: {} })

    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: {},
      docLimit: '1',
    })
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error.code).toBe('DOCUMENT_LIMIT_REACHED')
    expect(state.documents.size).toBe(1)
  })

  it('only counts the caller\'s own documents', async () => {
    await request('POST', '/documents', { userId: 'user-2', body: {} })

    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: {},
      docLimit: '1',
    })
    expect(res.status).toBe(201)
  })

  it('treats a missing header as unlimited', async () => {
    await request('POST', '/documents', { userId: 'user-1', body: {} })
    await request('POST', '/documents', { userId: 'user-1', body: {} })

    const res = await request('POST', '/documents', { userId: 'user-1', body: {} })
    expect(res.status).toBe(201)
  })

  it('treats a malformed header as absent', async () => {
    await request('POST', '/documents', { userId: 'user-1', body: {} })

    const res = await request('POST', '/documents', {
      userId: 'user-1',
      body: {},
      docLimit: 'banana',
    })
    expect(res.status).toBe(201)
  })
})

describe('GET /documents', () => {
  it('lists only the caller\'s documents as summaries', async () => {
    await request('POST', '/documents', { userId: 'user-1', body: { title: 'Mine' } })
    await request('POST', '/documents', { userId: 'user-2', body: { title: 'Theirs' } })

    const res = await request('GET', '/documents', { userId: 'user-1' })
    expect(res.status).toBe(200)
    const { documents } = await res.json()
    expect(documents).toHaveLength(1)
    expect(documents[0].title).toBe('Mine')
    expect(documents[0]).not.toHaveProperty('contentJson')
  })
})

describe('GET /documents/:id', () => {
  it('returns the full document to its owner', async () => {
    const created = await request('POST', '/documents', {
      userId: 'user-1',
      body: { title: 'Detail' },
    })
    const { document } = await created.json()

    const res = await request('GET', `/documents/${document.id}`, { userId: 'user-1' })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.document.id).toBe(document.id)
    expect(body.document.contentJson).toBeTruthy()
  })

  it('answers 404 for another user\'s document', async () => {
    const created = await request('POST', '/documents', { userId: 'user-1', body: {} })
    const { document } = await created.json()

    const res = await request('GET', `/documents/${document.id}`, { userId: 'user-2' })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error.code).toBe('NOT_FOUND')
  })

  it('answers 404 for an unknown id', async () => {
    const res = await request('GET', '/documents/nope', { userId: 'user-1' })
    expect(res.status).toBe(404)
  })
})

describe('PATCH /documents/:id', () => {
  it('updates the title', async () => {
    const created = await request('POST', '/documents', {
      userId: 'user-1',
      body: { title: 'Before' },
    })
    const { document } = await created.json()

    const res = await request('PATCH', `/documents/${document.id}`, {
      userId: 'user-1',
      body: { title: 'After' },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.document.title).toBe('After')
  })

  it('rejects an empty update with 422', async () => {
    const created = await request('POST', '/documents', { userId: 'user-1', body: {} })
    const { document } = await created.json()

    const res = await request('PATCH', `/documents/${document.id}`, {
      userId: 'user-1',
      body: {},
    })
    expect(res.status).toBe(422)
  })

  it('answers 404 when updating another user\'s document', async () => {
    const created = await request('POST', '/documents', { userId: 'user-1', body: {} })
    const { document } = await created.json()

    const res = await request('PATCH', `/documents/${document.id}`, {
      userId: 'user-2',
      body: { title: 'Hijacked' },
    })
    expect(res.status).toBe(404)
  })
})

describe('DELETE /documents/:id', () => {
  it('deletes and answers 204', async () => {
    const created = await request('POST', '/documents', { userId: 'user-1', body: {} })
    const { document } = await created.json()

    const res = await request('DELETE', `/documents/${document.id}`, { userId: 'user-1' })
    expect(res.status).toBe(204)

    const gone = await request('GET', `/documents/${document.id}`, { userId: 'user-1' })
    expect(gone.status).toBe(404)
  })

  it('answers 404 when deleting another user\'s document', async () => {
    const created = await request('POST', '/documents', { userId: 'user-1', body: {} })
    const { document } = await created.json()

    const res = await request('DELETE', `/documents/${document.id}`, { userId: 'user-2' })
    expect(res.status).toBe(404)
    expect(state.documents.size).toBe(1)
  })
})

describe('unknown routes', () => {
  it('answers 404 with the error envelope', async () => {
    const res = await fetch(`${baseUrl}/nope`)
    expect(res.status).toBe(404)
    await expect(res.json()).resolves.toEqual({
      error: { code: 'NOT_FOUND', message: 'Not found' },
    })
  })
})
