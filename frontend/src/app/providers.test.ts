import { describe, expect, it } from 'vitest'
import { makeQueryClient } from './providers'
import { ApiError } from '@/lib/api-error'
import { sessionKey } from '@/features/auth/use-session'
import type { Session } from '@/lib/types'

const session: Session = {
  user: { id: 'u1', email: 'user@example.com', createdAt: '2026-01-01T00:00:00.000Z' },
  subscription: null,
  isSubscriber: true,
}

describe('makeQueryClient', () => {
  it('invalidates the session when a request fails with 403', async () => {
    const client = makeQueryClient()
    client.setQueryData(sessionKey, session)

    await client
      .fetchQuery({
        queryKey: ['documents'],
        queryFn: () =>
          Promise.reject(
            new ApiError(403, 'A subscription is required', 'SUBSCRIPTION_REQUIRED'),
          ),
      })
      .catch(() => {})

    expect(client.getQueryState(sessionKey)?.isInvalidated).toBe(true)
  })

  it('leaves the session alone on unrelated failures', async () => {
    const client = makeQueryClient()
    client.setQueryData(sessionKey, session)

    await client
      .fetchQuery({
        queryKey: ['documents'],
        queryFn: () => Promise.reject(new ApiError(404, 'Not found')),
      })
      .catch(() => {})

    expect(client.getQueryState(sessionKey)?.isInvalidated).toBe(false)
  })
})
