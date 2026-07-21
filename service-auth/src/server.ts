// Must come first: it loads .env.local and validates JWT_SECRET at import time.
import { env } from './config/env.js'
import { createApp } from './app.js'
import { logger } from './utils/logger.js'

const app = createApp()

const server = app.listen(env.port, () => {
  logger.info(`listening on http://localhost:${env.port} (${env.nodeEnv})`)
})

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(
      `port ${env.port} is already in use by another process. ` +
        `Free it (lsof -nP -iTCP:${env.port} -sTCP:LISTEN) or set PORT in .env.local.`,
    )
    process.exit(1)
  }
  throw err
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    logger.info(`${signal} received, shutting down`)
    server.close(() => process.exit(0))
  })
}
