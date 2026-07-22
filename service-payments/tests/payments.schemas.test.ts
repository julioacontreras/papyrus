import { describe, expect, it } from 'vitest'
import { checkoutSchema, portalSchema, reconcileSchema } from '../src/services/payments.schemas.js'

describe('checkoutSchema', () => {
  it('accepts a valid payload', () => {
    const parsed = checkoutSchema.parse({ userId: 'user-1', email: 'a@b.com' })
    expect(parsed).toEqual({ userId: 'user-1', email: 'a@b.com' })
  })

  it.each([
    [{ email: 'a@b.com' }, 'userId is required'],
    [{ userId: '', email: 'a@b.com' }, 'userId is required'],
    [{ userId: 'x'.repeat(65), email: 'a@b.com' }, undefined],
    [{ userId: 'user-1' }, 'email is required'],
    [{ userId: 'user-1', email: 'nope' }, 'email must be valid'],
  ])('rejects %j', (payload, message) => {
    const result = checkoutSchema.safeParse(payload)
    expect(result.success).toBe(false)
    if (!result.success && message) {
      expect(result.error.issues[0]?.message).toBe(message)
    }
  })
})

describe('portalSchema', () => {
  it('accepts a valid email', () => {
    expect(portalSchema.parse({ email: 'a@b.com' })).toEqual({ email: 'a@b.com' })
  })

  it('rejects a missing or malformed email', () => {
    expect(portalSchema.safeParse({}).success).toBe(false)
    expect(portalSchema.safeParse({ email: 'nope' }).success).toBe(false)
  })
})

describe('reconcileSchema', () => {
  it('accepts a Stripe checkout session id', () => {
    expect(reconcileSchema.parse({ sessionId: 'cs_test_a1B2' })).toEqual({
      sessionId: 'cs_test_a1B2',
    })
  })

  it.each([[{}], [{ sessionId: 'sub_123' }], [{ sessionId: 'cs_' }], [{ sessionId: 'cs_abc!' }]])(
    'rejects %j',
    (payload) => {
      expect(reconcileSchema.safeParse(payload).success).toBe(false)
    },
  )
})
