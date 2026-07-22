import { ApiError } from './api-error'
import type { Api } from './api'
import { documentPatchSchema } from './types'
import type { Doc, DocumentPatch, Session, Subscription } from './types'

/**
 * In-memory backend that lets the frontend run standalone, without
 * service-auth / service-api / service-payments, reviewable end-to-end.
 *
 * It deliberately mirrors the *shape* of the server's decisions — 401 without
 * a session, 403 without a subscription, 404 for another user's document — so
 * that swapping in `httpApi` changes no screen. It is NOT a security model:
 * everything here is client-side and trivially bypassed, which is exactly why
 * the real gating lives on the server.
 *
 * Enabled whenever VITE_USE_MOCK_API is anything but "false" — the fallback
 * when no .env.local exists; .env.example ships "false" (real services).
 */

const STORE_KEY = 'papyrus.mock.v1'
const LATENCY_MS = 220
/** Simulates the Stripe webhook arriving after the browser redirect. */
const WEBHOOK_DELAY_MS = 4000

interface MockUser {
  id: string
  email: string
  password: string
  createdAt: string
  subscription: Subscription | null
}

interface MockStore {
  users: MockUser[]
  docs: (Doc & { userId: string })[]
  /** Stands in for the session cookie. */
  currentUserId: string | null
  /** Checkout sessions awaiting their "webhook". */
  pendingCheckouts: Record<string, { userId: string; activateAt: number }>
}

const emptyStore = (): MockStore => ({
  users: [],
  docs: [],
  currentUserId: null,
  pendingCheckouts: {},
})

function load(): MockStore {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? { ...emptyStore(), ...JSON.parse(raw) } : emptyStore()
  } catch {
    return emptyStore()
  }
}

function save(store: MockStore) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch {
    /* quota or private mode — the session just won't survive a reload */
  }
}

const delay = () => new Promise((r) => setTimeout(r, LATENCY_MS))
const id = () => Math.random().toString(36).slice(2, 11)
const now = () => new Date().toISOString()

const EMPTY_DOC = JSON.stringify({ type: 'doc', content: [] })

function isActive(sub: Subscription | null): boolean {
  return sub !== null && (sub.status === 'active' || sub.status === 'trialing')
}

/** Applies any checkout whose simulated webhook is now due. */
function settlePendingCheckouts(store: MockStore) {
  for (const [sessionId, pending] of Object.entries(store.pendingCheckouts)) {
    if (Date.now() < pending.activateAt) continue
    activate(store, pending.userId)
    delete store.pendingCheckouts[sessionId]
  }
}

function activate(store: MockStore, userId: string) {
  const user = store.users.find((u) => u.id === userId)
  if (!user) return
  const periodEnd = new Date()
  periodEnd.setMonth(periodEnd.getMonth() + 1)
  user.subscription = {
    status: 'active',
    priceId: 'price_mock_papyrus_pro',
    currentPeriodEnd: periodEnd.toISOString(),
    cancelAtPeriodEnd: false,
  }
}

function toSession(user: MockUser): Session {
  return {
    user: { id: user.id, email: user.email, createdAt: user.createdAt },
    subscription: user.subscription,
    isSubscriber: isActive(user.subscription),
  }
}

function requireUser(store: MockStore): MockUser {
  settlePendingCheckouts(store)
  const user = store.users.find((u) => u.id === store.currentUserId)
  if (!user) throw new ApiError(401, 'Your session expired. Log in again.')
  return user
}

/** Free accounts get one document; mirrors the gateway's `x-doc-limit` cap. */
const FREE_DOCUMENT_LIMIT = 1

/** The mock equivalent of the cap service-notes enforces on create. */
function enforceDocumentLimit(store: MockStore, user: MockUser): void {
  if (isActive(user.subscription)) return
  const owned = store.docs.filter((d) => d.userId === user.id).length
  if (owned >= FREE_DOCUMENT_LIMIT) {
    throw new ApiError(
      403,
      'Free accounts can have one document. Upgrade to Pro for unlimited documents.',
      'DOCUMENT_LIMIT_REACHED',
    )
  }
}

async function mutate<T>(fn: (store: MockStore) => T): Promise<T> {
  await delay()
  const store = load()
  const result = fn(store)
  save(store)
  return result
}

const summary = (d: Doc) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt })

export const mockApi: Api = {
  register: (body) =>
    mutate((store) => {
      const email = body.email.trim().toLowerCase()
      if (store.users.some((u) => u.email === email)) {
        throw new ApiError(409, 'An account with that email already exists.')
      }
      const user: MockUser = {
        id: id(),
        email,
        password: body.password,
        createdAt: now(),
        subscription: null,
      }
      store.users.push(user)
      store.currentUserId = user.id
      return toSession(user)
    }),

  login: (body) =>
    mutate((store) => {
      const email = body.email.trim().toLowerCase()
      const user = store.users.find(
        (u) => u.email === email && u.password === body.password,
      )
      // One message for both branches: never reveal which emails exist.
      if (!user) throw new ApiError(401, 'Email or password is incorrect.')
      store.currentUserId = user.id
      return toSession(user)
    }),

  logout: () =>
    mutate((store) => {
      store.currentUserId = null
    }),

  me: () =>
    mutate((store) => {
      settlePendingCheckouts(store)
      const user = store.users.find((u) => u.id === store.currentUserId)
      return user ? toSession(user) : null
    }),

  startCheckout: () =>
    mutate((store) => {
      const user = requireUser(store)
      const sessionId = `cs_test_${id()}`
      store.pendingCheckouts[sessionId] = {
        userId: user.id,
        activateAt: Date.now() + WEBHOOK_DELAY_MS,
      }
      // Stripe would redirect here after payment; the mock jumps straight to
      // the success route so the "confirming payment" state is exercised.
      return { url: `/billing/success?session_id=${sessionId}` }
    }),

  openBillingPortal: () =>
    mutate((store) => {
      requireUser(store)
      return { url: '/billing/portal-unavailable' }
    }),

  reconcileCheckout: (sessionId) =>
    mutate((store) => {
      const user = requireUser(store)
      const pending = store.pendingCheckouts[sessionId]
      // Mirrors the server fallback: read the checkout session from the
      // payment provider and grant access from that, not from the redirect.
      if (pending && pending.userId === user.id) {
        activate(store, user.id)
        delete store.pendingCheckouts[sessionId]
      }
      return toSession(requireUser(store))
    }),

  listDocuments: () =>
    mutate((store) => {
      const user = requireUser(store)
      return store.docs
        .filter((d) => d.userId === user.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(summary)
    }),

  createDocument: () =>
    mutate((store) => {
      const user = requireUser(store)
      enforceDocumentLimit(store, user)
      const doc = {
        id: id(),
        userId: user.id,
        title: 'Untitled document',
        contentJson: EMPTY_DOC,
        createdAt: now(),
        updatedAt: now(),
      }
      store.docs.unshift(doc)
      return doc
    }),

  getDocument: (docId) =>
    mutate((store) => {
      const user = requireUser(store)
      // Row-level ownership is part of the lookup, not a separate check —
      // another user's document is indistinguishable from a missing one.
      const doc = store.docs.find((d) => d.id === docId && d.userId === user.id)
      if (!doc) throw new ApiError(404, "That document doesn't exist.")
      return doc
    }),

  updateDocument: (docId: string, rawPatch: DocumentPatch) =>
    mutate((store) => {
      const user = requireUser(store)
      // Validate the payload the way the service will, so a malformed patch
      // fails here too instead of only at the boundary that doesn't exist yet.
      const parsed = documentPatchSchema.safeParse(rawPatch)
      if (!parsed.success) throw new ApiError(400, 'Invalid document update.')
      const patch = parsed.data

      const doc = store.docs.find((d) => d.id === docId && d.userId === user.id)
      if (!doc) throw new ApiError(404, "That document doesn't exist.")
      if (patch.title !== undefined) doc.title = patch.title
      if (patch.contentJson !== undefined) doc.contentJson = patch.contentJson
      doc.updatedAt = now()
      return doc
    }),

  deleteDocument: (docId) =>
    mutate((store) => {
      const user = requireUser(store)
      const index = store.docs.findIndex(
        (d) => d.id === docId && d.userId === user.id,
      )
      if (index === -1) throw new ApiError(404, "That document doesn't exist.")
      store.docs.splice(index, 1)
    }),

  track: async (event, props) => {
    if (import.meta.env.DEV) console.debug('[analytics]', event, props ?? {})
  },
}
