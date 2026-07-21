/**
 * The document shape the API returns. `userId` stays internal: the client
 * already knows who it is, and echoing the owner id back would only invite
 * someone to try sending a different one.
 */
export interface PublicDocument {
  id: string
  title: string
  contentJson: string
  createdAt: Date
  updatedAt: Date
}

/** What list endpoints return: everything but the (potentially large) body. */
export interface DocumentSummary {
  id: string
  title: string
  createdAt: Date
  updatedAt: Date
}

export interface DocumentRow extends PublicDocument {
  userId: string
}

export function toPublicDocument(row: DocumentRow): PublicDocument {
  return {
    id: row.id,
    title: row.title,
    contentJson: row.contentJson,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
