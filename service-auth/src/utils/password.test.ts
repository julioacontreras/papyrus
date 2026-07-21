import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from './password.js'

describe('password', () => {
  it('hashes and verifies a matching password', async () => {
    const hashed = await hashPassword('correct horse battery staple')
    expect(hashed).toMatch(/^\$argon2id\$/)
    await expect(verifyPassword(hashed, 'correct horse battery staple')).resolves.toBe(true)
  })

  it('rejects a wrong password', async () => {
    const hashed = await hashPassword('correct horse battery staple')
    await expect(verifyPassword(hashed, 'wrong password entirely')).resolves.toBe(false)
  })

  it('produces a different hash for the same input (unique salt)', async () => {
    const [a, b] = await Promise.all([hashPassword('same input'), hashPassword('same input')])
    expect(a).not.toBe(b)
  })

  it('returns false instead of throwing on a corrupt hash', async () => {
    await expect(verifyPassword('not-a-real-hash', 'anything')).resolves.toBe(false)
    await expect(verifyPassword('', 'anything')).resolves.toBe(false)
  })
})
