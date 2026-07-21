import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

/**
 * HTTP-level tests: the real app, routes, controllers, middlewares, and
 * service logic, with only the persistence layer replaced by in-memory fakes
 * that mirror the repositories' semantics (unique emails, single-use refresh
 * tokens, family revocation on reuse).
 *
 * The credential rate limiter is module-level state shared by register and
 * login (10 requests per window per IP), so the test that exhausts it runs
 * last and every earlier test stays within that budget.
 */

const state = vi.hoisted(() => {
  interface StoredUser {
    id: string
    email: string
    passwordHash: string
    createdAt: Date
    typeSubscription: string
  }
  interface StoredToken {
    id: string
    userId: string
    tokenHash: string
    familyId: string
    expiresAt: Date
    revokedAt: Date | null
  }
  return {
    usersById: new Map<string, StoredUser>(),
    usersByEmail: new Map<string, StoredUser>(),
    tokensByHash: new Map<string, StoredToken>(),
    norm: (email: string) => email.trim().toLowerCase(),
  }
})

vi.mock('../../src/repositories/user.repository.js', () => ({
  userRepository: {
    async existsByEmail(email: string) {
      return state.usersByEmail.has(state.norm(email))
    },
    async create(input: { email: string; passwordHash: string }) {
      const email = state.norm(input.email)
      if (state.usersByEmail.has(email)) throw { code: 'P2002' }
      const user = {
        id: crypto.randomUUID(),
        email,
        passwordHash: input.passwordHash,
        createdAt: new Date(),
        typeSubscription: 'FREE',
      }
      state.usersById.set(user.id, user)
      state.usersByEmail.set(email, user)
      const { passwordHash: _omit, ...row } = user
      return row
    },
    async findById(id: string) {
      const user = state.usersById.get(id)
      if (!user) return null
      const { passwordHash: _omit, ...row } = user
      return row
    },
    async findByEmailWithHash(email: string) {
      return state.usersByEmail.get(state.norm(email)) ?? null
    },
    async setTier(id: string, tier: string) {
      const user = state.usersById.get(id)
      // Same shape Prisma throws when update() finds no row.
      if (!user) throw { code: 'P2025' }
      user.typeSubscription = tier
      const { passwordHash: _omit, ...row } = user
      return row
    },
  },
}))

vi.mock('../../src/repositories/refresh-token.repository.js', () => ({
  refreshTokenRepository: {
    async issue(input: { userId: string; tokenHash: string; expiresAt: Date; familyId?: string }) {
      const row = {
        id: crypto.randomUUID(),
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId ?? crypto.randomUUID(),
        expiresAt: input.expiresAt,
        revokedAt: null,
      }
      state.tokensByHash.set(row.tokenHash, row)
      return row
    },
    async consume(tokenHash: string, now: Date = new Date()) {
      const token = state.tokensByHash.get(tokenHash)
      if (!token) return { status: 'invalid' as const }
      if (token.revokedAt !== null) {
        for (const row of state.tokensByHash.values()) {
          if (row.familyId === token.familyId && row.revokedAt === null) row.revokedAt = now
        }
        return { status: 'reuse_detected' as const, userId: token.userId, familyId: token.familyId }
      }
      if (token.expiresAt <= now) return { status: 'invalid' as const }
      token.revokedAt = now
      return { status: 'ok' as const, userId: token.userId, familyId: token.familyId }
    },
    async revokeFamilyByTokenHash(tokenHash: string, now: Date = new Date()) {
      const token = state.tokensByHash.get(tokenHash)
      if (!token) return false
      for (const row of state.tokensByHash.values()) {
        if (row.familyId === token.familyId && row.revokedAt === null) row.revokedAt = now
      }
      return true
    },
    async revokeAllForUser(userId: string, now: Date = new Date()) {
      let count = 0
      for (const row of state.tokensByHash.values()) {
        if (row.userId === userId && row.revokedAt === null) {
          row.revokedAt = now
          count += 1
        }
      }
      return count
    },
  },
}))

import { createApp } from '../../src/app.js'

let server: Server
let baseUrl: string

beforeAll(async () => {
  server = createApp().listen(0)
  await new Promise<void>((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  )
})

function post(path: string, body?: unknown, cookies?: Record<string, string>) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookies
        ? { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }
        : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

function get(path: string, cookies?: Record<string, string>) {
  return fetch(`${baseUrl}${path}`, {
    headers: cookies
      ? { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }
      : {},
  })
}

/** First name=value pair of every Set-Cookie header. */
function cookiesFrom(res: globalThis.Response): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(';')[0] ?? ''
    const eq = pair.indexOf('=')
    out[pair.slice(0, eq)] = pair.slice(eq + 1)
  }
  return out
}

const EMAIL = 'flow@example.com'
const PASSWORD = 'a-long-enough-password'

// Cookies captured along the flow; tests in this file run in order.
let session: Record<string, string> = {}

describe('infrastructure routes', () => {
  it('answers the health check', async () => {
    const res = await get('/health')
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ status: 'ok', service: 'service-auth' })
  })

  it('shapes unknown routes as the standard error envelope', async () => {
    const res = await get('/definitely-not-a-route')
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error.code).toBe('NOT_FOUND')
  })
})

describe('register', () => {
  it('creates the account and signs the session in via cookies', async () => {
    const res = await post('/auth/register', { email: EMAIL, password: PASSWORD })

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.user.email).toBe(EMAIL)
    expect(body.user.passwordHash).toBeUndefined()

    const cookies = cookiesFrom(res)
    expect(cookies.at).toBeTruthy()
    expect(cookies.rt).toBeTruthy()

    const rawRt = res.headers.getSetCookie().find((c) => c.startsWith('rt='))
    expect(rawRt).toContain('Path=/auth/refresh')
    expect(rawRt).toContain('HttpOnly')
  })

  it('rejects a duplicate email with 409', async () => {
    const res = await post('/auth/register', { email: EMAIL, password: PASSWORD })
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('EMAIL_TAKEN')
  })

  it('rejects an invalid body with 422 and a field message', async () => {
    const res = await post('/auth/register', { email: 'nope', password: PASSWORD })
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })
})

describe('login', () => {
  it('exchanges valid credentials for cookies', async () => {
    const res = await post('/auth/login', { email: EMAIL, password: PASSWORD })

    expect(res.status).toBe(200)
    expect((await res.json()).user.email).toBe(EMAIL)
    session = cookiesFrom(res)
    expect(session.at).toBeTruthy()
    expect(session.rt).toBeTruthy()
  })

  it('answers a wrong password with the generic 401', async () => {
    const res = await post('/auth/login', { email: EMAIL, password: 'not-the-password' })
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('INVALID_CREDENTIALS')
  })

  it('answers an unknown email with the same generic 401', async () => {
    const res = await post('/auth/login', { email: 'ghost@example.com', password: PASSWORD })
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('INVALID_CREDENTIALS')
  })

  it('downgrades validation failures to the same generic 401', async () => {
    const res = await post('/auth/login', { email: 'not-an-email', password: '' })
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('INVALID_CREDENTIALS')
  })
})

describe('me', () => {
  it('requires the access cookie', async () => {
    const res = await get('/auth/me')
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED')
  })

  it('returns the signed-in user', async () => {
    const res = await get('/auth/me', { at: session.at! })
    expect(res.status).toBe(200)
    expect((await res.json()).user.email).toBe(EMAIL)
  })
})

describe('refresh', () => {
  it('rejects a request without the refresh cookie', async () => {
    const res = await post('/auth/refresh')
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('INVALID_REFRESH_TOKEN')
  })

  it('rotates the refresh token and reissues both cookies', async () => {
    const res = await post('/auth/refresh', undefined, { rt: session.rt! })

    expect(res.status).toBe(200)
    const rotated = cookiesFrom(res)
    expect(rotated.rt).toBeTruthy()
    expect(rotated.rt).not.toBe(session.rt)

    const oldRt = session.rt!
    session = rotated
    // Keep the spent token around for the replay test below.
    session.spentRt = oldRt
  })

  it('detects replay of the spent token and revokes the whole family', async () => {
    const replay = await post('/auth/refresh', undefined, { rt: session.spentRt! })
    expect(replay.status).toBe(401)
    expect((await replay.json()).error.code).toBe('TOKEN_REUSE_DETECTED')

    // The successor issued a moment ago fell with the family.
    const successor = await post('/auth/refresh', undefined, { rt: session.rt! })
    expect(successor.status).toBe(401)
    expect((await successor.json()).error.code).toBe('TOKEN_REUSE_DETECTED')
  })
})

describe('logout', () => {
  it('answers 204 with or without a session', async () => {
    const anonymous = await post('/auth/logout')
    expect(anonymous.status).toBe(204)

    const login = await post('/auth/login', { email: EMAIL, password: PASSWORD })
    const { rt } = cookiesFrom(login)
    const res = await post('/auth/logout', undefined, { rt: rt! })
    expect(res.status).toBe(204)

    // The revoked token can no longer refresh.
    const after = await post('/auth/refresh', undefined, { rt: rt! })
    expect(after.status).toBe(401)
  })
})

describe('internal: set subscription tier', () => {
  // vitest.setup.ts sets INTERNAL_API_KEY to this value before env.ts loads.
  const KEY = 'vitest-internal-key'

  function putSubscription(userId: string, body: unknown, key?: string) {
    return fetch(`${baseUrl}/internal/users/${userId}/subscription`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        ...(key ? { 'x-internal-key': key } : {}),
      },
      body: JSON.stringify(body),
    })
  }

  it('rejects a request without the internal key', async () => {
    const res = await putSubscription('any-id', { typeSubscription: 'PRO' })
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED')
  })

  it('rejects a wrong internal key', async () => {
    const res = await putSubscription('any-id', { typeSubscription: 'PRO' }, 'wrong-key')
    expect(res.status).toBe(401)
  })

  it('updates the tier and returns the public user', async () => {
    const userId = state.usersByEmail.get(EMAIL)!.id

    const res = await putSubscription(userId, { typeSubscription: 'PRO' }, KEY)

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.user.typeSubscription).toBe('PRO')
    expect(body.user.passwordHash).toBeUndefined()

    // The change is visible to the rest of the API, not just in the response.
    const login = await post('/auth/login', { email: EMAIL, password: PASSWORD })
    const me = await get('/auth/me', { at: cookiesFrom(login).at! })
    expect((await me.json()).user.typeSubscription).toBe('PRO')
  })

  it('rejects a tier outside the union with 422', async () => {
    const userId = state.usersByEmail.get(EMAIL)!.id
    const res = await putSubscription(userId, { typeSubscription: 'GOLD' }, KEY)
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('answers 404 USER_NOT_FOUND for an unknown user', async () => {
    const res = await putSubscription('no-such-user', { typeSubscription: 'PRO' }, KEY)
    expect(res.status).toBe(404)
    expect((await res.json()).error.code).toBe('USER_NOT_FOUND')
  })
})

describe('rate limiting', () => {
  it('cuts off credential endpoints with 429 RATE_LIMITED', async () => {
    // The credential limiter allows 10 requests per window across register and
    // login; earlier tests consumed most of that budget, so a short burst of
    // invalid-body logins (cheap: rejected before any hashing) must hit the lid.
    let limited: globalThis.Response | null = null
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const res = await post('/auth/login', { email: 'not-an-email', password: '' })
      if (res.status === 429) {
        limited = res
        break
      }
    }

    expect(limited).not.toBeNull()
    expect((await limited!.json()).error.code).toBe('RATE_LIMITED')
  })
})
