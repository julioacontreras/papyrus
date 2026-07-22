// '../../generated' resolves from src/config/ during dev and from
// dist/config/ after build, because both are siblings of the generated
// client's parent. See schema.prisma.
import { PrismaClient } from '../../generated/prisma/index.js'

/**
 * Only the repositories import this. Nothing above the repository layer holds
 * a handle to the database, which is what keeps the ownership rules in the
 * repositories from being bypassable.
 *
 * The globalThis guard survives tsx/vitest module reloads, which would
 * otherwise open a new connection pool per reload until SQLite refuses.
 */
const globalForPrisma = globalThis as unknown as { __papyrusNotesPrisma?: PrismaClient }

export const prisma: PrismaClient =
  globalForPrisma.__papyrusNotesPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__papyrusNotesPrisma = prisma
}
