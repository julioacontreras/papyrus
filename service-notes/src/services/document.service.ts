import type { DocumentSummary, PublicDocument } from '../models/document.model.js'
import { toPublicDocument } from '../models/document.model.js'
import { documentRepository } from '../repositories/document.repository.js'
import { AppError } from '../shared/errors/AppError.js'
import { NotFoundError } from '../shared/errors/NotFoundError.js'
import type {
  CreateDocumentInput,
  UpdateDocumentInput,
} from '../validators/document.validator.js'

/**
 * Business rules for documents. Thin today — the interesting invariant
 * (ownership) is enforced structurally by the repository, so this layer's job
 * is mapping rows to public shapes and turning "no row" into a 404.
 *
 * "Not yours" and "does not exist" both surface as NOT_FOUND on purpose:
 * a 403 would confirm to a guesser that the id they tried is real.
 */
export const documentService = {
  /**
   * `limit` caps how many documents the caller may own; undefined means
   * unlimited. Count-then-create is not transactional, so two concurrent
   * creates could both pass the check — acceptable for a per-user cap.
   */
  async create(
    userId: string,
    input: CreateDocumentInput,
    limit?: number,
  ): Promise<PublicDocument> {
    if (limit !== undefined) {
      const count = await documentRepository.countByUser(userId)
      if (count >= limit) {
        throw new AppError(
          403,
          'DOCUMENT_LIMIT_REACHED',
          'Free accounts can have one document. Upgrade to Pro for unlimited documents.',
        )
      }
    }
    const row = await documentRepository.create({ userId, ...input })
    return toPublicDocument(row)
  },

  async list(userId: string): Promise<DocumentSummary[]> {
    return documentRepository.listByUser(userId)
  },

  async getById(userId: string, id: string): Promise<PublicDocument> {
    const row = await documentRepository.findByIdForUser(id, userId)
    if (row === null) {
      throw new NotFoundError('Document not found')
    }
    return toPublicDocument(row)
  },

  async update(
    userId: string,
    id: string,
    input: UpdateDocumentInput,
  ): Promise<PublicDocument> {
    const row = await documentRepository.updateForUser(id, userId, input)
    if (row === null) {
      throw new NotFoundError('Document not found')
    }
    return toPublicDocument(row)
  },

  async remove(userId: string, id: string): Promise<void> {
    const deleted = await documentRepository.deleteForUser(id, userId)
    if (!deleted) {
      throw new NotFoundError('Document not found')
    }
  },
}
