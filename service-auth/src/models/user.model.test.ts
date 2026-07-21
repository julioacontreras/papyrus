import { describe, expect, it } from 'vitest'
import { parseSubscriptionTier, toPublicUser } from './user.model.js'

describe('parseSubscriptionTier', () => {
  it('accepts known tiers', () => {
    expect(parseSubscriptionTier('FREE')).toBe('FREE')
    expect(parseSubscriptionTier('PRO')).toBe('PRO')
  })

  it('fails closed to FREE on anything unrecognised', () => {
    expect(parseSubscriptionTier('ENTERPRISE')).toBe('FREE')
    expect(parseSubscriptionTier('pro')).toBe('FREE')
    expect(parseSubscriptionTier(null)).toBe('FREE')
    expect(parseSubscriptionTier(42)).toBe('FREE')
    expect(parseSubscriptionTier(undefined)).toBe('FREE')
  })
})

describe('toPublicUser', () => {
  it('maps the row and validates the tier', () => {
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const user = toPublicUser({
      id: 'u1',
      email: 'a@b.com',
      createdAt,
      typeSubscription: 'PRO',
    })

    expect(user).toEqual({ id: 'u1', email: 'a@b.com', createdAt, typeSubscription: 'PRO' })
  })

  it('never carries a passwordHash even if the row has one', () => {
    const row = {
      id: 'u1',
      email: 'a@b.com',
      createdAt: new Date(),
      typeSubscription: 'garbage',
      passwordHash: '$argon2id$secret',
    }
    const user = toPublicUser(row)

    expect(user).not.toHaveProperty('passwordHash')
    expect(user.typeSubscription).toBe('FREE')
  })
})
