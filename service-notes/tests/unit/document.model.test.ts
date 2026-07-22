import { describe, expect, it } from 'vitest'
import { toPublicDocument } from '../../src/models/document.model.js'
import type { DocumentRow } from '../../src/models/document.model.js'

describe('toPublicDocument', () => {
  it('strips userId and keeps the public fields', () => {
    const row: DocumentRow = {
      id: 'doc-1',
      userId: 'user-1',
      title: 'Untitled',
      contentJson: '{}',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-02T00:00:00Z'),
    }

    const publicDoc = toPublicDocument(row)

    expect(publicDoc).toEqual({
      id: 'doc-1',
      title: 'Untitled',
      contentJson: '{}',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })
    expect(publicDoc).not.toHaveProperty('userId')
  })
})
