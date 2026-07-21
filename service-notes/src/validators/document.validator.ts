import { z } from 'zod'

/**
 * `contentJson` must parse as a JSON object so the database never stores a
 * string the editor cannot load. The document structure itself is TipTap's
 * concern; the server only guards the envelope.
 */
const contentJsonSchema = z
  .string()
  .max(512 * 1024, 'Document content is too large')
  .refine((value) => {
    try {
      const parsed: unknown = JSON.parse(value)
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    } catch {
      return false
    }
  }, 'contentJson must be a JSON-encoded object')

const titleSchema = z
  .string()
  .trim()
  .min(1, 'Title must not be empty')
  .max(200, 'Title must be at most 200 characters')

/** Both fields optional on create: the schema defaults cover a blank document. */
export const createDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    contentJson: contentJsonSchema.optional(),
  })
  .strict()

export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    contentJson: contentJsonSchema.optional(),
  })
  .strict()
  .refine(
    (value) => value.title !== undefined || value.contentJson !== undefined,
    'Provide at least one of title or contentJson',
  )

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>
