// '../generated' resolves from src/ during dev and from dist/ after build,
// because both are siblings of the generated client. See schema.prisma.
import { PrismaClient } from '../generated/prisma/index.js'

/**
 * Not exported from the package index. Consumers get `authService`; nobody
 * outside this directory holds a handle to the database, which is what keeps
 * the ownership rules in the repositories from being bypassable.
 *
 * The globalThis guard survives tsx/vitest module reloads, which would
 * otherwise open a new connection pool per reload until SQLite refuses.
 */
const globalForPrisma = globalThis as unknown as { __folioAuthPrisma?: PrismaClient }

export const prisma: PrismaClient =
  globalForPrisma.__folioAuthPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__folioAuthPrisma = prisma
}
