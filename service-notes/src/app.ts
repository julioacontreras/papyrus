import express from 'express'
import type { Express } from 'express'
import helmet from 'helmet'
import { errorHandler } from './middlewares/error.middleware.js'
import { router } from './routes/index.js'

/**
 * App assembly, kept separate from server.ts so tests can mount it with
 * supertest without binding a port.
 */
export function createApp(): Express {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  // Documents carry TipTap JSON, which can be large; 1mb leaves headroom over
  // the validator's 512kb contentJson ceiling without accepting arbitrarily
  // large bodies.
  app.use(express.json({ limit: '1mb' }))

  app.use(router)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  app.use(errorHandler)

  return app
}
