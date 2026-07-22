import { describe, expect, it, vi, beforeEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import cookieParser from 'cookie-parser'
import type { Request } from 'express'
import { makeUser, mockAuthModule } from '../helpers/auth.js'

vi.mock('@papyrus/auth', () => mockAuthModule())

const { authService } = await import('@papyrus/auth')
const { requireAuth, currentUser } = await import('../../src/middleware/require-auth.js')
const { errorHandler, HttpError } = await import('../../src/utils/http-error.js')
const { ACCESS_COOKIE } = await import('../../src/utils/cookies.js')

const authenticate = vi.mocked(authService.authenticate)

function makeApp() {
  const app = express()
  app.use(cookieParser())
  app.get('/private', requireAuth, (req, res) => {
    res.status(200).json({ userId: currentUser(req).id })
  })
  app.use(errorHandler)
  return app
}

describe('requireAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('answers 401 when no access cookie is present', async () => {
    const res = await request(makeApp()).get('/private')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
    expect(authenticate).not.toHaveBeenCalled()
  })

  it('answers 401 when the token does not resolve to a user', async () => {
    authenticate.mockResolvedValue(null)

    const res = await request(makeApp())
      .get('/private')
      .set('Cookie', `${ACCESS_COOKIE}=stale-token`)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
    expect(authenticate).toHaveBeenCalledWith('stale-token')
  })

  it('attaches the resolved user to the request', async () => {
    authenticate.mockResolvedValue(makeUser({ id: 'user-42' }))

    const res = await request(makeApp())
      .get('/private')
      .set('Cookie', `${ACCESS_COOKIE}=good-token`)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ userId: 'user-42' })
  })

  it('forwards errors thrown by the auth service', async () => {
    authenticate.mockRejectedValue(new HttpError(401, 'TOKEN_EXPIRED', 'Expired'))

    const res = await request(makeApp())
      .get('/private')
      .set('Cookie', `${ACCESS_COOKIE}=expired-token`)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('TOKEN_EXPIRED')
  })
})

describe('currentUser', () => {
  it('throws 401 when requireAuth never ran', () => {
    expect(() => currentUser({} as Request)).toThrowError(
      expect.objectContaining({ status: 401, code: 'UNAUTHENTICATED' }),
    )
  })

  it('returns the user requireAuth attached', () => {
    const user = makeUser()
    expect(currentUser({ user } as Request)).toBe(user)
  })
})
