import express from 'express'
import type { Express } from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler } from './utils/http-error.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { billingRouter } from './modules/billing/billing.routes.js'
import { documentsRouter } from './modules/documents/documents.routes.js'
import { eventsRouter } from './modules/events/events.routes.js'

/**
 * App assembly, kept separate from server.ts so tests can mount it with
 * supertest without binding a port.
 */
export function createApp(): Express {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  if (!env.isProduction) {
    // Lets the frontend dev server call the API directly, without the Vite
    // proxy. credentials:true because auth rides on cookies.
    app.use(cors({ origin: env.corsOrigin, credentials: true }))
  }
  // Bodies are small JSON credential payloads — except documents, whose
  // TipTap contentJson can legitimately reach 512kb (service-notes' validator
  // ceiling), so that path gets the same 1mb headroom service-notes allows.
  const smallJson = express.json({ limit: '32kb' })
  const documentJson = express.json({ limit: '1mb' })
  app.use((req, res, next) => {
    const parser = req.path.startsWith('/api/documents') ? documentJson : smallJson
    parser(req, res, next)
  })
  app.use(cookieParser())

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'service-api' })
  })

  // Gateway surface for the frontend, which only ever talks to this service
  // through the Vite /api proxy. Auth behaviour lives in @folio/auth; these
  // routes translate it into the Session shape the frontend parses.
  app.use('/api/auth', authRouter)
  // Billing rides on identity only (requireAuth inside): checkout/portal must
  // work for FREE users, so no requireSubscription here.
  app.use('/api/billing', billingRouter)
  // PRO-only surface: the router mounts requireAuth + requireSubscription
  // itself — the frontend guard is UX only. Proxies through service-notes.
  app.use('/api/documents', documentsRouter)
  // Fire-and-forget analytics from the frontend. No auth: landing events are
  // anonymous; the router attaches userId itself when the cookie resolves.
  app.use('/api/events', eventsRouter)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  app.use(errorHandler)

  return app
}
