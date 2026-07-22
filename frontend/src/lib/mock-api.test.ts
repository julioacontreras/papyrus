import { beforeEach, describe, expect, it } from 'vitest'
import { mockApi } from './mock-api'
import { ApiError } from './api-error'

/*
 * These assert the *contract* the real services must honour, using the mock as
 * a stand-in: which statuses come back for which access attempt. When
 * service-api lands, the same expectations should hold against it.
 */

const alice = { email: 'alice@example.com', password: 'correct-horse' }
const bob = { email: 'bob@example.com', password: 'battery-staple' }

async function status(fn: () => Promise<unknown>): Promise<number> {
  try {
    await fn()
    return 200
  } catch (error) {
    if (error instanceof ApiError) return error.status
    throw error
  }
}

/** Drives the mock's simulated Stripe webhook to completion. */
async function subscribe() {
  await mockApi.startCheckout()
  const raw = JSON.parse(localStorage.getItem('papyrus.mock.v1')!)
  const [sessionId] = Object.keys(raw.pendingCheckouts)
  return mockApi.reconcileCheckout(sessionId)
}

beforeEach(() => localStorage.clear())

describe('sessions', () => {
  it('registers a user and returns them unsubscribed', async () => {
    const session = await mockApi.register(alice)
    expect(session.user.email).toBe(alice.email)
    expect(session.isSubscriber).toBe(false)
    expect(session.subscription).toBeNull()
  })

  it('rejects a duplicate email', async () => {
    await mockApi.register(alice)
    expect(await status(() => mockApi.register(alice))).toBe(409)
  })

  it('gives the same error for a wrong password and an unknown email', async () => {
    await mockApi.register(alice)
    const wrongPassword = await mockApi
      .login({ ...alice, password: 'nope' })
      .catch((e: ApiError) => e.message)
    const unknownEmail = await mockApi
      .login({ email: 'nobody@example.com', password: 'nope' })
      .catch((e: ApiError) => e.message)

    // Distinguishing them would leak which accounts exist.
    expect(wrongPassword).toBe(unknownEmail)
  })

  it('resolves to null instead of throwing when signed out', async () => {
    await expect(mockApi.me()).resolves.toBeNull()
  })
})

describe('free-tier document limit', () => {
  it('answers 401 for document routes with no session', async () => {
    expect(await status(() => mockApi.listDocuments())).toBe(401)
    expect(await status(() => mockApi.createDocument())).toBe(401)
  })

  it('lets a free account create and work with one document', async () => {
    await mockApi.register(alice)

    const doc = await mockApi.createDocument()
    await expect(mockApi.listDocuments()).resolves.toHaveLength(1)
    await expect(
      mockApi.updateDocument(doc.id, { title: 'Mine' }),
    ).resolves.toMatchObject({ title: 'Mine' })
    await expect(mockApi.getDocument(doc.id)).resolves.toMatchObject({
      title: 'Mine',
    })
  })

  it('refuses a free account a second document with DOCUMENT_LIMIT_REACHED', async () => {
    await mockApi.register(alice)
    await mockApi.createDocument()

    const error = await mockApi.createDocument().catch((e: ApiError) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(403)
    expect((error as ApiError).code).toBe('DOCUMENT_LIMIT_REACHED')
  })

  it('frees the slot again when the document is deleted', async () => {
    await mockApi.register(alice)
    const doc = await mockApi.createDocument()
    await mockApi.deleteDocument(doc.id)

    await expect(mockApi.createDocument()).resolves.toMatchObject({
      title: 'Untitled document',
    })
  })

  it('lifts the limit once the subscription is active', async () => {
    await mockApi.register(alice)
    await mockApi.createDocument()
    const session = await subscribe()

    expect(session.isSubscriber).toBe(true)
    expect(session.subscription?.status).toBe('active')
    await expect(mockApi.createDocument()).resolves.toMatchObject({
      title: 'Untitled document',
    })
  })

  it('does not lift the limit from the redirect alone', async () => {
    await mockApi.register(alice)
    await mockApi.createDocument()
    await mockApi.startCheckout()

    // The checkout URL exists, but until the webhook (or reconciliation)
    // lands the server still enforces the free cap.
    expect(await status(() => mockApi.createDocument())).toBe(403)
  })
})

describe('document ownership', () => {
  it("hides another user's document behind a 404", async () => {
    await mockApi.register(alice)
    await subscribe()
    const aliceDoc = await mockApi.createDocument()

    await mockApi.logout()
    await mockApi.register(bob)
    await subscribe()

    expect(await status(() => mockApi.getDocument(aliceDoc.id))).toBe(404)
    expect(
      await status(() => mockApi.updateDocument(aliceDoc.id, { title: 'Mine' })),
    ).toBe(404)
    expect(await status(() => mockApi.deleteDocument(aliceDoc.id))).toBe(404)
    await expect(mockApi.listDocuments()).resolves.toEqual([])
  })

  it('persists documents across logout and login', async () => {
    await mockApi.register(alice)
    await subscribe()
    const doc = await mockApi.createDocument()
    await mockApi.updateDocument(doc.id, { title: 'Q3 memo' })

    await mockApi.logout()
    await mockApi.login(alice)

    await expect(mockApi.listDocuments()).resolves.toEqual([
      expect.objectContaining({ id: doc.id, title: 'Q3 memo' }),
    ])
  })

  it('orders the list by most recently edited', async () => {
    await mockApi.register(alice)
    await subscribe()
    const first = await mockApi.createDocument()
    const second = await mockApi.createDocument()
    await mockApi.updateDocument(first.id, { contentJson: '{"type":"doc"}' })

    const list = await mockApi.listDocuments()
    expect(list.map((d) => d.id)).toEqual([first.id, second.id])
  })
})
