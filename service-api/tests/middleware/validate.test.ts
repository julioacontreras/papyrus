import { describe, expect, it } from 'vitest'
import express from 'express'
import request from 'supertest'
import { z } from 'zod'
import { validate } from '../../src/middleware/validate.js'
import { errorHandler } from '../../src/utils/http-error.js'

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
})

function makeApp(options?: Parameters<typeof validate>[1]) {
  const app = express()
  app.use(express.json())
  app.post('/echo', validate(schema, options), (req, res) => {
    res.status(200).json(req.body)
  })
  app.use(errorHandler)
  return app
}

describe('validate', () => {
  it('replaces req.body with the parsed, normalised value', async () => {
    const res = await request(makeApp())
      .post('/echo')
      .send({ email: '  USER@Example.COM ' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ email: 'user@example.com' })
  })

  it('answers 422 VALIDATION_ERROR with the first issue message by default', async () => {
    const res = await request(makeApp()).post('/echo').send({ email: 'nope' })

    expect(res.status).toBe(422)
    expect(res.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Enter a valid email address',
    })
  })

  it('applies the error overrides without leaking field-level detail', async () => {
    const res = await request(
      makeApp({
        errorStatus: 401,
        errorCode: 'INVALID_CREDENTIALS',
        errorMessage: 'Invalid email or password',
      }),
    )
      .post('/echo')
      .send({ email: 'nope' })

    expect(res.status).toBe(401)
    expect(res.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    })
  })
})
