import { ApiError } from './api-error'
import {
  documentSchema,
  documentSummarySchema,
  sessionSchema,
  type AnalyticsEvent,
  type Credentials,
  type Doc,
  type DocumentPatch,
  type DocumentSummary,
  type Session,
} from './types'
import { z } from 'zod'

/**
 * Every network call the app can make. Two implementations satisfy it: the
 * real HTTP client below, and the in-memory mock in `mock-api.ts` used while
 * service-api / service-auth / service-payments are not built yet.
 */
export interface Api {
  register(body: Credentials): Promise<Session>
  login(body: Credentials): Promise<Session>
  logout(): Promise<void>
  /** Resolves to null when there is no valid session — not an error path. */
  me(): Promise<Session | null>

  startCheckout(): Promise<{ url: string }>
  openBillingPortal(): Promise<{ url: string }>
  /** Server-side reconciliation fallback when the webhook is late. */
  reconcileCheckout(sessionId: string): Promise<Session>

  listDocuments(): Promise<DocumentSummary[]>
  createDocument(): Promise<Doc>
  getDocument(id: string): Promise<Doc>
  updateDocument(id: string, patch: DocumentPatch): Promise<Doc>
  deleteDocument(id: string): Promise<void>

  track(event: AnalyticsEvent, props?: Record<string, unknown>): Promise<void>
}

const BASE = '/api'

/** Refresh is attempted at most once per failed request, and concurrent 401s
 *  share one in-flight refresh so a page with several queries doesn't rotate
 *  the refresh token N times (which the server reads as token reuse). */
let refreshInFlight: Promise<boolean> | null = null

async function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

async function request<T>(
  path: string,
  init: RequestInit & { schema?: z.ZodType<T>; retryOn401?: boolean } = {},
): Promise<T> {
  const { schema, retryOn401 = true, ...rest } = init

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      ...rest,
      // Cookies carry the session; nothing auth-related is ever read from JS.
      credentials: 'include',
      headers: {
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...rest.headers,
      },
    })
  } catch {
    throw new ApiError(0, 'Network unavailable. Check your connection.')
  }

  if (response.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) {
      return request(path, { ...init, retryOn401: false })
    }
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    // service-api wraps failures as { error: { code, message } }.
    const detail =
      body && typeof body === 'object' && 'error' in body
        ? (body as { error: unknown }).error
        : body
    const message =
      (detail && typeof detail === 'object' && 'message' in detail
        ? String((detail as { message: unknown }).message)
        : null) ?? defaultMessageFor(response.status)
    const code =
      detail && typeof detail === 'object' && 'code' in detail
        ? String((detail as { code: unknown }).code)
        : undefined
    throw new ApiError(response.status, message, code)
  }

  if (response.status === 204) return undefined as T
  const json = await response.json()
  return schema ? schema.parse(json) : (json as T)
}

function defaultMessageFor(status: number): string {
  if (status === 401) return 'Your session expired. Log in again.'
  if (status === 403) return 'A subscription is required for this action.'
  if (status === 404) return "That document doesn't exist."
  if (status === 429) return 'Too many attempts. Wait a moment and try again.'
  if (status >= 500) return 'Something went wrong on our side.'
  return 'Request failed.'
}

const json = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })

export const httpApi: Api = {
  register: (body) =>
    request('/auth/register', { ...json(body), schema: sessionSchema }),
  login: (body) =>
    request('/auth/login', { ...json(body), schema: sessionSchema }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: async () => {
    try {
      return await request('/auth/me', { schema: sessionSchema })
    } catch (error) {
      // A missing session is the normal anonymous case, not a failure.
      if (error instanceof ApiError && error.isUnauthorized) return null
      throw error
    }
  },

  startCheckout: () =>
    request('/billing/checkout', {
      method: 'POST',
      schema: z.object({ url: z.string() }),
    }),
  openBillingPortal: () =>
    request('/billing/portal', {
      method: 'POST',
      schema: z.object({ url: z.string() }),
    }),
  reconcileCheckout: (sessionId) =>
    request('/billing/reconcile', {
      ...json({ sessionId }),
      schema: sessionSchema,
    }),

  listDocuments: () =>
    request('/documents', { schema: z.array(documentSummarySchema) }),
  createDocument: () =>
    request('/documents', { method: 'POST', schema: documentSchema }),
  getDocument: (id) =>
    request(`/documents/${id}`, { schema: documentSchema }),
  updateDocument: (id, patch) =>
    request(`/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
      schema: documentSchema,
    }),
  deleteDocument: (id) => request(`/documents/${id}`, { method: 'DELETE' }),

  track: async (event, props) => {
    // Analytics must never break a user flow.
    try {
      await request('/events', { ...json({ event, props }) })
    } catch {
      /* ignore */
    }
  },
}
