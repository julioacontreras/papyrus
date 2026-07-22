import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { callAnalytics } from '../../../src/modules/events/analytics.client.js'

const fetchMock = vi.fn()

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('callAnalytics', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('POSTs the event payload and returns the stored event', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { event: { id: 'evt-1' } }))

    const result = await callAnalytics<{ event: { id: string } }>('/events', {
      event: 'landing_viewed',
    })

    expect(result).toEqual({ event: { id: 'evt-1' } })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('/events')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ event: 'landing_viewed' })
  })

  it('maps a network failure to 502 ANALYTICS_UNAVAILABLE', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    await expect(callAnalytics('/events', {})).rejects.toMatchObject({
      status: 502,
      code: 'ANALYTICS_UNAVAILABLE',
    })
  })

  it('re-throws the upstream error envelope unchanged', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, { error: { code: 'VALIDATION_ERROR', message: 'bad event' } }),
    )

    await expect(callAnalytics('/events', {})).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'bad event',
    })
  })

  it('falls back to a generic error when the failure body is not the envelope', async () => {
    fetchMock.mockResolvedValue(new Response('oops', { status: 500 }))

    await expect(callAnalytics('/events', {})).rejects.toMatchObject({
      status: 500,
      code: 'ANALYTICS_ERROR',
    })
  })
})
