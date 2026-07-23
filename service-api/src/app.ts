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

  const health = (_req: express.Request, res: express.Response) => {
    res.status(200).json({ status: 'ok', service: 'service-api' })
  }
  // `/health` is the origin health check (Render). `/api/health` is the same
  // probe reachable through the frontend's same-origin `/api` proxy, so the
  // client can wait out a free-tier cold start before entering the app.
  app.get('/health', health)
  app.get('/api/health', health)

  // Gateway surface for the frontend, which only ever talks to this service
  // through the Vite /api proxy. Auth behaviour lives in @papyrus/auth; these
  // routes translate it into the Session shape the frontend parses.
  app.use('/api/auth', authRouter)
  // Billing rides on identity only (requireAuth inside): checkout/portal must
  // work for FREE users, so no requireSubscription here.
  app.use('/api/billing', billingRouter)
  // Documents ride on identity (requireAuth inside); the free tier is capped
  // per-create via x-doc-limit. Proxies through service-notes.
  app.use('/api/documents', documentsRouter)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  app.use(errorHandler)

  return app
}
