import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './utils/http-error.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
/**
 * App assembly, kept separate from server.ts so tests can mount it with
 * supertest without binding a port.
 */
export function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.use(helmet());
    if (!env.isProduction) {
        // Lets the frontend dev server call the API directly, without the Vite
        // proxy. credentials:true because auth rides on cookies.
        app.use(cors({ origin: env.corsOrigin, credentials: true }));
    }
    // Bodies here are small JSON credential payloads; the default 100kb is more
    // room than any of them needs.
    app.use(express.json({ limit: '32kb' }));
    app.use(cookieParser());
    app.get('/health', (_req, res) => {
        res.status(200).json({ status: 'ok', service: 'service-api' });
    });
    // Gateway surface for the frontend, which only ever talks to this service
    // through the Vite /api proxy. Auth behaviour lives in @folio/auth; these
    // routes translate it into the Session shape the frontend parses.
    app.use('/api/auth', authRouter);
    // Billing rides on identity only (requireAuth inside): checkout/portal must
    // work for FREE users, so no requireSubscription here.
    app.use('/api/billing', billingRouter);
    // PRO-only surfaces (documents proxy, etc.) must mount behind
    // `requireAuth, requireSubscription` — the frontend guard is UX only.
    app.use((_req, res) => {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    });
    app.use(errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map