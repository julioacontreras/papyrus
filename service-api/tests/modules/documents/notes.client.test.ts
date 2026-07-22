import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { callNotes } from '../../../src/modules/documents/notes.client.js'

const fetchMock = vi.fn()

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('callNotes', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('forwards the user id header and serialises the body when present', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { document: { id: 'doc-1' } }))

    const result = await callNotes<{ document: { id: string } }>('POST', '/documents', 'user-1', {
      title: 'Hello',
    })

    expect(result).toEqual({ document: { id: 'doc-1' } })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('/documents')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({
      'x-user-id': 'user-1',
      'Content-Type': 'application/json',
    })
    expect(JSON.parse(init.body as string)).toEqual({ title: 'Hello' })
  })

  it('omits the content-type header and body on bodyless requests', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { documents: [] }))

    await callNotes('GET', '/documents', 'user-1')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Content-Type')
    expect(init.body).toBeUndefined()
  })

  it('returns undefined for a 204 without touching the body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(callNotes('DELETE', '/documents/doc-1', 'user-1')).resolves.toBeUndefined()
  })

  it('maps a network failure to 502 NOTES_UNAVAILABLE', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    await expect(callNotes('GET', '/documents', 'user-1')).rejects.toMatchObject({
      status: 502,
      code: 'NOTES_UNAVAILABLE',
    })
  })

  it('re-throws the upstream error envelope unchanged', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, { error: { code: 'DOCUMENT_NOT_FOUND', message: 'No such document' } }),
    )

    await expect(callNotes('GET', '/documents/doc-x', 'user-1')).rejects.toMatchObject({
      status: 404,
      code: 'DOCUMENT_NOT_FOUND',
      message: 'No such document',
    })
  })

  it('falls back to a generic error when the failure body is not the envelope', async () => {
    fetchMock.mockResolvedValue(new Response('oops', { status: 500 }))

    await expect(callNotes('GET', '/documents', 'user-1')).rejects.toMatchObject({
      status: 500,
      code: 'NOTES_ERROR',
    })
  })
})
