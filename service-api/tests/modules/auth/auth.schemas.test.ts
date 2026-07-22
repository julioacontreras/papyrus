import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema } from '../../../src/modules/auth/auth.schemas.js'

describe('registerSchema', () => {
  it('normalises the email and accepts a strong password', () => {
    const parsed = registerSchema.parse({
      email: '  USER@Example.COM ',
      password: 'a-long-enough-password',
    })

    expect(parsed.email).toBe('user@example.com')
  })

  it('rejects an invalid email', () => {
    const result = registerSchema.safeParse({ email: 'nope', password: 'a-long-enough-password' })

    expect(result.success).toBe(false)
  })

  it('rejects passwords shorter than 12 characters', () => {
    const result = registerSchema.safeParse({ email: 'user@example.com', password: 'short' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Use at least 12 characters')
    }
  })

  it('rejects passwords beyond the 72-character bcrypt ceiling', () => {
    const result = registerSchema.safeParse({
      email: 'user@example.com',
      password: 'x'.repeat(73),
    })

    expect(result.success).toBe(false)
  })
})

describe('loginSchema', () => {
  it('accepts any non-empty password up to 72 characters', () => {
    const parsed = loginSchema.parse({ email: 'user@example.com', password: 'x' })

    expect(parsed.password).toBe('x')
  })

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: '' }).success).toBe(false)
  })
})
