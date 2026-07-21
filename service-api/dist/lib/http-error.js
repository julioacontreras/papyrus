import { isAuthError } from '@folio/auth';
import { env } from '../config/env.js';
export class HttpError extends Error {
    status;
    code;
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
        this.name = 'HttpError';
    }
}
export function errorHandler(error, _req, res, next) {
    if (res.headersSent) {
        next(error);
        return;
    }
    if (isAuthError(error)) {
        if (error.code === 'TOKEN_REUSE_DETECTED') {
            // Worth a log line of its own: this is a stolen-token signal, not churn.
            console.warn('[security] refresh token reuse detected; family revoked');
        }
        // AppError carries its HTTP status; the thrower decides once.
        res.status(error.status).json({
            error: { code: error.code, message: error.message },
        });
        return;
    }
    if (error instanceof HttpError) {
        res.status(error.status).json({ error: { code: error.code, message: error.message } });
        return;
    }
    // Anything unrecognised is a bug. Log it in full, tell the client nothing.
    console.error('[api] unhandled error', error);
    res.status(500).json({
        error: {
            code: 'INTERNAL_ERROR',
            message: env.isProduction ? 'Something went wrong' : String(error),
        },
    });
}
//# sourceMappingURL=http-error.js.map