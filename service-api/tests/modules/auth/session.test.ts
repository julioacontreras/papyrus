import { describe, expect, it } from 'vitest'
import { toSession } from '../../../src/modules/auth/session.js'
import { makeUser } from '../../helpers/auth.js'

describe('toSession', () => {
  it('maps a FREE user to a non-subscriber session', () => {
    const user = makeUser({ typeSubscription: 'FREE' })

    expect(toSession(user)).toEqual({
      user: { id: user.id, email: user.email, createdAt: user.createdAt },
      subscription: null,
      isSubscriber: false,
    })
  })

  it('marks a PRO user as subscriber', () => {
    expect(toSession(makeUser({ typeSubscription: 'PRO' })).isSubscriber).toBe(true)
  })

  it('does not leak fields beyond the session contract', () => {
    const session = toSession(makeUser())

    expect(Object.keys(session).sort()).toEqual(['isSubscriber', 'subscription', 'user'])
    expect(Object.keys(session.user).sort()).toEqual(['createdAt', 'email', 'id'])
  })
})
