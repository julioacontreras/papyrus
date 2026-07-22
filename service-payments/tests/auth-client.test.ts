import { afterEach, describe, expect, it, vi } from 'vitest'
import { setSubscriptionTier } from '../src/utils/auth-client.js'

describe('setSubscriptionTier', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('PUTs the tier to service-auth with the internal key', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    await setSubscriptionTier('user/1', 'PRO')

    expect(fetchMock).toHaveBeenCalledWith(
      'http://auth.test/internal/users/user%2F1/subscription',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': 'test-internal-key',
        },
        body: JSON.stringify({ typeSubscription: 'PRO' }),
      },
    )
  })

  it('throws with status and body when service-auth rejects the update', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: () => Promise.resolve('bad key'),
      }),
    )

    await expect(setSubscriptionTier('user-1', 'FREE')).rejects.toThrow(
      '[payments] service-auth rejected tier update (401): bad key',
    )
  })

  it('still throws when the rejection body cannot be read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.reject(new Error('stream error')),
      }),
    )

    await expect(setSubscriptionTier('user-1', 'FREE')).rejects.toThrow(
      '[payments] service-auth rejected tier update (500): ',
    )
  })
})
