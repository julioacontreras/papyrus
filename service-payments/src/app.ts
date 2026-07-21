import express from 'express'
import type { Express } from 'express'
import helmet from 'helmet'
import { errorHandler } from './utils/http-error.js'
import { paymentsRouter } from './modules/payments/payments.routes.js'

/**
 * App assembly, kept separate from server.ts so tests can mount it with
 * supertest without binding a port.
 */
export function createApp(): Express {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  // Bodies here are small JSON payment payloads; 32kb is plenty.
  app.use(express.json({ limit: '32kb' }))

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'service-payments' })
  })

  app.use('/api/payments', paymentsRouter)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  app.use(errorHandler)

  return app
}
