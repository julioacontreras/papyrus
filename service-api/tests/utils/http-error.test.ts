import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import { mockAuthModule } from '../helpers/auth.js'

vi.mock('@papyrus/auth', () => mockAuthModule())

const { AppError } = await import('@papyrus/auth')
const { HttpError, errorHandler } = await import('../../src/utils/http-error.js')

function makeApp(thrower: () => never) {
  const app = express()
  app.get('/boom', (_req, _res, next) => {
    try {
      thrower()
    } catch (error) {
      next(error)
    }
  })
  app.use(errorHandler)
  return app
}

describe('HttpError', () => {
  it('carries status, code and message', () => {
    const error = new HttpError(404, 'NOT_FOUND', 'missing')

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('HttpError')
    expect(error.status).toBe(404)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.message).toBe('missing')
  })
})

describe('errorHandler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('serialises an HttpError into the error envelope', async () => {
    const res = await request(
      makeApp(() => {
        throw new HttpError(422, 'VALIDATION_ERROR', 'bad input')
      }),
    ).get('/boom')

    expect(res.status).toBe(422)
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'bad input' } })
  })

  it('serialises an auth AppError with its own status', async () => {
    const res = await request(
      makeApp(() => {
        throw new AppError(409, 'EMAIL_TAKEN', 'Email already registered')
      }),
    ).get('/boom')

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('EMAIL_TAKEN')
  })

  it('logs a security warning on refresh token reuse', async () => {
    const res = await request(
      makeApp(() => {
        throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Reuse detected')
      }),
    ).get('/boom')

    expect(res.status).toBe(401)
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('refresh token reuse detected'),
    )
  })

  it('answers 500 INTERNAL_ERROR for unrecognised errors and logs them', async () => {
    const res = await request(
      makeApp(() => {
        throw new Error('kaboom')
      }),
    ).get('/boom')

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('INTERNAL_ERROR')
    // Non-production: the message carries the original error for debugging.
    expect(res.body.error.message).toContain('kaboom')
    expect(console.error).toHaveBeenCalled()
  })

  it('delegates to the next handler when headers were already sent', async () => {
    const app = express()
    app.get('/boom', (_req, res, next) => {
      res.status(200).write('partial')
      next(new HttpError(400, 'LATE', 'too late'))
    })
    app.use(errorHandler)
    // Sentinel handler behind errorHandler: it only runs if errorHandler
    // delegated with next(error) instead of writing a second response.
    app.use(((_error, _req, res, _next) => {
      res.end('+delegated')
    }) as express.ErrorRequestHandler)

    const res = await request(app).get('/boom')

    expect(res.status).toBe(200)
    expect(res.text).toBe('partial+delegated')
  })
})
