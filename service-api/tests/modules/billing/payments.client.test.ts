import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { callPayments } from '../../../src/modules/billing/payments.client.js'
import { HttpError } from '../../../src/utils/http-error.js'

const fetchMock = vi.fn()

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('callPayments', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('POSTs the body and returns the parsed payload', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { url: 'https://stripe.example/session' }))

    const result = await callPayments<{ url: string }>('/api/payments/checkout', {
      userId: 'user-1',
      email: 'user@example.com',
    })

    expect(result).toEqual({ url: 'https://stripe.example/session' })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('/api/payments/checkout')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ userId: 'user-1', email: 'user@example.com' })
  })

  it('maps a network failure to 502 PAYMENTS_UNAVAILABLE', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    await expect(callPayments('/api/payments/checkout', {})).rejects.toMatchObject({
      status: 502,
      code: 'PAYMENTS_UNAVAILABLE',
    })
  })

  it('re-throws the upstream error envelope unchanged', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, { error: { code: 'ALREADY_SUBSCRIBED', message: 'Already PRO' } }),
    )

    await expect(callPayments('/api/payments/checkout', {})).rejects.toMatchObject({
      status: 409,
      code: 'ALREADY_SUBSCRIBED',
      message: 'Already PRO',
    })
  })

  it('falls back to a generic error when the failure body is not the envelope', async () => {
    fetchMock.mockResolvedValue(new Response('gateway timeout', { status: 504 }))

    const error = await callPayments('/api/payments/portal', {}).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({ status: 504, code: 'PAYMENTS_ERROR' })
  })
})
