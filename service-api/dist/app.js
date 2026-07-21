import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { errorHandler } from './lib/http-error.js';
import { authRouter } from './modules/auth/auth.routes.js';
/**
 * App assembly, kept separate from server.ts so tests can mount it with
 * supertest without binding a port.
 */
export function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.use(helmet());
    // Bodies here are small JSON credential payloads; the default 100kb is more
    // room than any of them needs.
    app.use(express.json({ limit: '32kb' }));
    app.use(cookieParser());
    app.get('/api/health', (_req, res) => {
        res.status(200).json({ status: 'ok' });
    });
    app.use('/api/auth', authRouter);
    app.use((_req, res) => {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    });
    app.use(errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map