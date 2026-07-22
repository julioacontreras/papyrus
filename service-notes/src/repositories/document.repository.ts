import { prisma } from '../config/database.js'
import type { DocumentRow, DocumentSummary } from '../models/document.model.js'

/**
 * The only place that reads the Document table. Every query is scoped by
 * userId — there is no method that fetches a document by id alone, so an
 * ownership check can never be forgotten above this layer: a document that
 * belongs to someone else is indistinguishable from one that does not exist.
 */

export const documentRepository = {
  async create(input: {
    userId: string
    title?: string
    contentJson?: string
  }): Promise<DocumentRow> {
    return prisma.document.create({
      data: {
        userId: input.userId,
        // Omitted fields fall through to the schema defaults.
        ...(input.title !== undefined && { title: input.title }),
        ...(input.contentJson !== undefined && { contentJson: input.contentJson }),
      },
    })
  },

  async countByUser(userId: string): Promise<number> {
    return prisma.document.count({ where: { userId } })
  },

  async findByIdForUser(id: string, userId: string): Promise<DocumentRow | null> {
    return prisma.document.findUnique({ where: { id, userId } })
  },

  /** Most recently edited first, matching the index in schema.prisma. */
  async listByUser(userId: string): Promise<DocumentSummary[]> {
    return prisma.document.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    })
  },

  /**
   * Returns null instead of throwing when the row does not exist (or belongs
   * to someone else): updateMany carries the userId scope into the WHERE
   * clause, where a bare update could not.
   */
  async updateForUser(
    id: string,
    userId: string,
    input: { title?: string; contentJson?: string },
  ): Promise<DocumentRow | null> {
    const { count } = await prisma.document.updateMany({
      where: { id, userId },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.contentJson !== undefined && { contentJson: input.contentJson }),
      },
    })
    if (count === 0) return null
    return prisma.document.findUnique({ where: { id, userId } })
  },

  /** True if a row was deleted; false means "not yours or not there". */
  async deleteForUser(id: string, userId: string): Promise<boolean> {
    const { count } = await prisma.document.deleteMany({ where: { id, userId } })
    return count > 0
  },
}
