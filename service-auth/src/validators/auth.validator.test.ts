import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema, setSubscriptionSchema } from './auth.validator.js'

describe('registerSchema', () => {
  it('trims and lowercases the email', () => {
    const parsed = registerSchema.parse({
      email: '  User@Example.COM  ',
      password: 'a-long-enough-password',
    })
    expect(parsed.email).toBe('user@example.com')
  })

  it('rejects an invalid email', () => {
    const result = registerSchema.safeParse({ email: 'not-an-email', password: 'a-long-enough-password' })
    expect(result.success).toBe(false)
  })

  it('rejects passwords shorter than 12 characters', () => {
    const result = registerSchema.safeParse({ email: 'a@b.com', password: 'short' })
    expect(result.success).toBe(false)
  })

  it('rejects passwords longer than 72 characters', () => {
    const result = registerSchema.safeParse({ email: 'a@b.com', password: 'x'.repeat(73) })
    expect(result.success).toBe(false)
  })

  it('accepts a valid payload', () => {
    const result = registerSchema.safeParse({ email: 'a@b.com', password: 'x'.repeat(12) })
    expect(result.success).toBe(true)
  })
})

describe('loginSchema', () => {
  it('only requires the password to be non-empty', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true)
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false)
  })

  it('normalizes the email like register does', () => {
    const parsed = loginSchema.parse({ email: ' A@B.com ', password: 'pw' })
    expect(parsed.email).toBe('a@b.com')
  })
})

describe('setSubscriptionSchema', () => {
  it('accepts each known tier', () => {
    expect(setSubscriptionSchema.parse({ typeSubscription: 'FREE' }).typeSubscription).toBe('FREE')
    expect(setSubscriptionSchema.parse({ typeSubscription: 'PRO' }).typeSubscription).toBe('PRO')
  })

  it('rejects a tier outside the union', () => {
    expect(setSubscriptionSchema.safeParse({ typeSubscription: 'GOLD' }).success).toBe(false)
  })

  it('rejects a missing tier', () => {
    expect(setSubscriptionSchema.safeParse({}).success).toBe(false)
  })
})
