// Must come first: it loads .env.local, and @folio/auth validates JWT_SECRET
// at import time.
import { env } from './config/env.js';
import { createApp } from './app.js';
const app = createApp();
const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`[api] port ${env.port} is already in use by another process. ` +
            `Free it (lsof -nP -iTCP:${env.port} -sTCP:LISTEN) or set PORT in .env.local.`);
        process.exit(1);
    }
    throw err;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        console.log(`[api] ${signal} received, shutting down`);
        server.close(() => process.exit(0));
    });
}
//# sourceMappingURL=server.js.map