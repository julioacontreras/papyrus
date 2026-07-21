import { Algorithm, hash, verify } from '@node-rs/argon2'

/**
 * OWASP's argon2id baseline (19 MiB, 2 iterations, 1 lane). The cost is
 * deliberately high enough that a leaked table is not a wordlist away from
 * plaintext, and low enough that a login stays well under 100ms.
 */
const OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const

export function hashPassword(plaintext: string): Promise<string> {
  return hash(plaintext, OPTIONS)
}

/**
 * Returns false rather than throwing on a malformed hash: a corrupted row
 * should read as "wrong password", not as a 500 that tells an attacker the
 * account exists and is in an unusual state.
 */
export async function verifyPassword(hashed: string, plaintext: string): Promise<boolean> {
  try {
    return await verify(hashed, plaintext, OPTIONS)
  } catch {
    return false
  }
}
