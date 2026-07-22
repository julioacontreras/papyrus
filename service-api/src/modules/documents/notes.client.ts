import { env } from '../../config/env.js'
import { HttpError } from '../../utils/http-error.js'

/**
 * Thin HTTP client for service-notes. The gateway owns identity: it resolves
 * the cookie to a user and forwards the id in `x-user-id`, which is the whole
 * auth contract service-notes trusts (it is never exposed publicly). Errors
 * come back in the shared { error: { code, message } } envelope and are
 * re-thrown as HttpError so the frontend sees them unchanged.
 */
export async function callNotes<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  userId: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${env.notesServiceUrl}${path}`, {
      method,
      headers: {
        'x-user-id': userId,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(502, 'NOTES_UNAVAILABLE', 'Documents are temporarily unavailable')
  }

  // DELETE succeeds with an empty 204; anything else carries a JSON body.
  if (response.status === 204) {
    return undefined as T
  }

  const payload: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as { error: { code?: unknown; message?: unknown } }).error
        : null
    throw new HttpError(
      response.status,
      typeof detail?.code === 'string' ? detail.code : 'NOTES_ERROR',
      typeof detail?.message === 'string' ? detail.message : 'Documents request failed',
    )
  }

  return payload as T
}
