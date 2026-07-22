import { describe, expect, it, vi, beforeEach } from 'vitest'
import request from 'supertest'
import { makeTokens, makeUser, mockAuthModule } from '../../helpers/auth.js'

vi.mock('@papyrus/auth', () => mockAuthModule())

const { authService, AppError } = await import('@papyrus/auth')
const { createApp } = await import('../../../src/app.js')
const { ACCESS_COOKIE, REFRESH_COOKIE } = await import('../../../src/utils/cookies.js')

const app = createApp()
const service = vi.mocked(authService)

function cookiesOf(res: request.Response): string[] {
  return (res.headers['set-cookie'] as unknown as string[]) ?? []
}

describe('POST /api/auth/register', () => {
  beforeEach(() => vi.clearAllMocks())

  it('creates the account, sets both cookies and answers 201 with the session', async () => {
    const user = makeUser()
    service.register.mockResolvedValue({ user, tokens: makeTokens() })

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'a-long-enough-password' })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      user: { id: user.id, email: user.email },
      subscription: null,
      isSubscriber: false,
    })
    const cookies = cookiesOf(res)
    expect(cookies.some((c) => c.startsWith(`${ACCESS_COOKIE}=access-token`))).toBe(true)
    expect(cookies.some((c) => c.startsWith(`${REFRESH_COOKIE}=refresh-token`))).toBe(true)
  })

  it('rejects an invalid body with 422 before touching the service', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'user@example.com', password: 'short' })

    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(service.register).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('exchanges credentials for cookies and a session', async () => {
    service.login.mockResolvedValue({
      user: makeUser({ typeSubscription: 'PRO' }),
      tokens: makeTokens(),
    })

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'whatever-pass' })

    expect(res.status).toBe(200)
    expect(res.body.isSubscriber).toBe(true)
    expect(cookiesOf(res).length).toBeGreaterThanOrEqual(2)
  })

  it('collapses validation failures into one generic 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'whatever-pass' })

    expect(res.status).toBe(401)
    expect(res.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    })
    expect(service.login).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/refresh', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rotates the tokens and reissues both cookies', async () => {
    service.refresh.mockResolvedValue({ user: makeUser(), tokens: makeTokens() })

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE}=old-refresh`)

    expect(res.status).toBe(200)
    expect(service.refresh).toHaveBeenCalledWith('old-refresh')
    expect(cookiesOf(res).some((c) => c.startsWith(`${REFRESH_COOKIE}=refresh-token`))).toBe(true)
  })

  it('answers 401 when the refresh cookie is missing', async () => {
    const res = await request(app).post('/api/auth/refresh')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN')
    expect(service.refresh).not.toHaveBeenCalled()
  })

  it('clears both cookies when the rotation fails', async () => {
    service.refresh.mockRejectedValue(new AppError(401, 'INVALID_REFRESH_TOKEN', 'Expired'))

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE}=dead-refresh`)

    expect(res.status).toBe(401)
    const cleared = cookiesOf(res)
    expect(cleared.some((c) => c.startsWith(`${ACCESS_COOKIE}=;`))).toBe(true)
    expect(cleared.some((c) => c.startsWith(`${REFRESH_COOKIE}=;`))).toBe(true)
  })
})

describe('POST /api/auth/logout', () => {
  beforeEach(() => vi.clearAllMocks())

  it('revokes the token family and clears cookies with 204', async () => {
    service.logout.mockResolvedValue(undefined)

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${REFRESH_COOKIE}=some-refresh`)

    expect(res.status).toBe(204)
    expect(service.logout).toHaveBeenCalledWith('some-refresh')
    expect(cookiesOf(res).length).toBeGreaterThanOrEqual(2)
  })

  it('stays 204 without a refresh cookie — logout is idempotent', async () => {
    service.logout.mockResolvedValue(undefined)

    const res = await request(app).post('/api/auth/logout')

    expect(res.status).toBe(204)
    expect(service.logout).toHaveBeenCalledWith(undefined)
  })
})

describe('GET /api/auth/me', () => {
  beforeEach(() => vi.clearAllMocks())

  it('answers the session for a signed-in user', async () => {
    service.authenticate.mockResolvedValue(makeUser({ id: 'user-7' }))

    const res = await request(app).get('/api/auth/me').set('Cookie', `${ACCESS_COOKIE}=token`)

    expect(res.status).toBe(200)
    expect(res.body.user.id).toBe('user-7')
  })

  it('answers 401 without a cookie', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })
})
