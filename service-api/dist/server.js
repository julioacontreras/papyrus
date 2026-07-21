// Must come first: it loads .env.local, and @folio/auth validates JWT_SECRET
// at import time.
import { env } from './config/env.js';
import { createApp } from './app.js';
const app = createApp();
const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        console.log(`[api] ${signal} received, shutting down`);
        server.close(() => process.exit(0));
    });
}
//# sourceMappingURL=server.js.map