import { describe, expect, it } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { PublicUser } from '@folio/auth'
import { requireSubscription } from './require-subscription.js'
import { errorHandler } from '../utils/http-error.js'

function makeUser(typeSubscription: 'FREE' | 'PRO'): PublicUser {
  return {
    id: 'user-1',
    email: 'user@example.com',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    typeSubscription,
  } as PublicUser
}

/** Mounts the middleware behind a stub that plays requireAuth's role. */
function makeApp(user: PublicUser | null) {
  const app = express()
  app.get(
    '/pro',
    (req, _res, next) => {
      if (user) req.user = user
      next()
    },
    requireSubscription,
    (_req, res) => {
      res.status(200).json({ ok: true })
    },
  )
  app.use(errorHandler)
  return app
}

describe('requireSubscription', () => {
  it('rejects a FREE user with 403 SUBSCRIPTION_REQUIRED', async () => {
    const res = await request(makeApp(makeUser('FREE'))).get('/pro')

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('SUBSCRIPTION_REQUIRED')
  })

  it('lets a PRO user through', async () => {
    const res = await request(makeApp(makeUser('PRO'))).get('/pro')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('answers 401 when no authenticated user is present', async () => {
    const res = await request(makeApp(null)).get('/pro')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })
})
