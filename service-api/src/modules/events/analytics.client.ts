import { env } from '../../config/env.js'
import { HttpError } from '../../utils/http-error.js'

/**
 * Thin HTTP client for service-analytics. The gateway owns identity: it sends
 * the authenticated user's id along when there is one, so service-analytics
 * never has to parse cookies or know how auth works. Errors come back in the
 * shared { error: { code, message } } envelope and are re-thrown as HttpError
 * so the frontend sees them unchanged.
 */
export async function callAnalytics<T>(path: string, body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${env.analyticsServiceUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(502, 'ANALYTICS_UNAVAILABLE', 'Analytics is temporarily unavailable')
  }

  const payload: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as { error: { code?: unknown; message?: unknown } }).error
        : null
    throw new HttpError(
      response.status,
      typeof detail?.code === 'string' ? detail.code : 'ANALYTICS_ERROR',
      typeof detail?.message === 'string' ? detail.message : 'Analytics request failed',
    )
  }

  return payload as T
}
