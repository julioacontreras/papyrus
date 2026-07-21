import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { httpApi } from './api'
import { ApiError } from './api-error'

/*
 * Covers the HTTP client that takes over once service-auth / service-api /
 * service-payments exist. The refresh-on-401 behaviour is the part worth
 * pinning down: get it wrong and you either log users out early or hammer the
 * refresh endpoint hard enough that reuse detection revokes the session.
 */

const fetchMock = vi.fn()

function json(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response
}

const session = {
  user: { id: 'u1', email: 'a@b.com', createdAt: '2026-01-01T00:00:00Z' },
  subscription: null,
  isSubscriber: false,
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('credentials', () => {
  it('sends cookies on every request and never reads a token from JS', async () => {
    fetchMock.mockResolvedValue(json([]))
    await httpApi.listDocuments()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/documents',
      expect.objectContaining({ credentials: 'include' }),
    )
  })
})

describe('401 handling', () => {
  it('refreshes once and replays the original request', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: 'expired' }, 401)) // /documents
      .mockResolvedValueOnce(json({}, 200)) // /auth/refresh
      .mockResolvedValueOnce(json([{ id: 'd1', title: 'x', updatedAt: '2026-07-01T00:00:00Z' }]))

    await expect(httpApi.listDocuments()).resolves.toHaveLength(1)

    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      '/api/documents',
      '/api/auth/refresh',
      '/api/documents',
    ])
  })

  it('gives up after one failed refresh instead of looping', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: 'expired' }, 401))
      .mockResolvedValueOnce(json({}, 401)) // refresh also rejected

    await expect(httpApi.listDocuments()).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('shares one refresh between concurrent 401s', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/auth/refresh') return Promise.resolve(json({}, 200))
      const call = fetchMock.mock.calls.filter((c) => c[0] === url).length
      // First attempt per endpoint fails; the replay succeeds.
      return Promise.resolve(call <= 2 ? json({ message: 'expired' }, 401) : json([]))
    })

    await Promise.all([httpApi.listDocuments(), httpApi.listDocuments()])

    const refreshes = fetchMock.mock.calls.filter(
      (c) => c[0] === '/api/auth/refresh',
    )
    // Two refreshes would rotate the token twice and look like token reuse.
    expect(refreshes).toHaveLength(1)
  })

  it('does not try to refresh a failed login', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'Email or password is incorrect.' }, 401))

    await expect(
      httpApi.login({ email: 'a@b.com', password: 'wrong-password' }),
    ).rejects.toThrow('Email or password is incorrect.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('me()', () => {
  it('resolves to null when signed out rather than throwing', async () => {
    fetchMock.mockResolvedValue(json({ message: 'no session' }, 401))
    await expect(httpApi.me()).resolves.toBeNull()
  })

  it('validates the response shape', async () => {
    fetchMock.mockResolvedValue(json({ user: { id: 'u1' } }))
    // A server that changes the contract should fail loudly here, not render
    // half-populated UI.
    await expect(httpApi.me()).rejects.toThrow()
  })

  it('returns the session when signed in', async () => {
    fetchMock.mockResolvedValue(json(session))
    await expect(httpApi.me()).resolves.toEqual(session)
  })
})

describe('errors', () => {
  it('uses the server message when there is one', async () => {
    fetchMock.mockResolvedValue(json({ message: 'A subscription is required.' }, 403))
    await expect(httpApi.createDocument()).rejects.toThrow(
      'A subscription is required.',
    )
  })

  it('falls back to a readable message when there is not', async () => {
    fetchMock.mockResolvedValue(json(null, 500))
    await expect(httpApi.createDocument()).rejects.toThrow(
      'Something went wrong on our side.',
    )
  })

  it('turns a network failure into a retryable ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await httpApi.listDocuments().catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.isRetryable).toBe(true)
  })

  it('never lets a failed analytics call surface to the caller', async () => {
    fetchMock.mockResolvedValue(json(null, 500))
    await expect(httpApi.track('landing_viewed')).resolves.toBeUndefined()
  })
})
