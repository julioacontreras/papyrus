import express from 'express'
import type { Express } from 'express'
import cookieParser from 'cookie-parser'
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
  // Bodies here are small JSON credential payloads; the default 100kb is more
  // room than any of them needs.
  app.use(express.json({ limit: '32kb' }))
  app.use(cookieParser())

  app.use(router)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  app.use(errorHandler)

  return app
}
