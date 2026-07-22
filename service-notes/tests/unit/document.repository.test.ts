import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRow } from '../../src/models/document.model.js'

const prismaMock = vi.hoisted(() => ({
  document: {
    create: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
}))

vi.mock('../../src/config/database.js', () => ({ prisma: prismaMock }))

const { documentRepository } = await import('../../src/repositories/document.repository.js')

const row: DocumentRow = {
  id: 'doc-1',
  userId: 'user-1',
  title: 'Untitled',
  contentJson: '{}',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('documentRepository.create', () => {
  it('passes only userId when title and contentJson are omitted (schema defaults apply)', async () => {
    prismaMock.document.create.mockResolvedValue(row)

    await documentRepository.create({ userId: 'user-1' })

    expect(prismaMock.document.create).toHaveBeenCalledWith({
      data: { userId: 'user-1' },
    })
  })

  it('includes the provided fields', async () => {
    prismaMock.document.create.mockResolvedValue(row)

    await documentRepository.create({
      userId: 'user-1',
      title: 'My note',
      contentJson: '{"type":"doc"}',
    })

    expect(prismaMock.document.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', title: 'My note', contentJson: '{"type":"doc"}' },
    })
  })
})

describe('documentRepository.countByUser', () => {
  it('counts rows scoped by userId', async () => {
    prismaMock.document.count.mockResolvedValue(2)

    await expect(documentRepository.countByUser('user-1')).resolves.toBe(2)
    expect(prismaMock.document.count).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    })
  })
})

describe('documentRepository.findByIdForUser', () => {
  it('scopes the lookup by id and userId', async () => {
    prismaMock.document.findUnique.mockResolvedValue(row)

    const result = await documentRepository.findByIdForUser('doc-1', 'user-1')

    expect(prismaMock.document.findUnique).toHaveBeenCalledWith({
      where: { id: 'doc-1', userId: 'user-1' },
    })
    expect(result).toBe(row)
  })
})

describe('documentRepository.listByUser', () => {
  it('selects summaries ordered by updatedAt desc', async () => {
    const summary = { id: 'doc-1', title: 'Untitled', createdAt: row.createdAt, updatedAt: row.updatedAt }
    prismaMock.document.findMany.mockResolvedValue([summary])

    const result = await documentRepository.listByUser('user-1')

    expect(prismaMock.document.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    })
    expect(result).toEqual([summary])
  })
})

describe('documentRepository.updateForUser', () => {
  it('returns null when no row matched', async () => {
    prismaMock.document.updateMany.mockResolvedValue({ count: 0 })

    const result = await documentRepository.updateForUser('doc-1', 'user-1', { title: 'x' })

    expect(result).toBeNull()
    expect(prismaMock.document.findUnique).not.toHaveBeenCalled()
  })

  it('re-reads the row after a successful update', async () => {
    prismaMock.document.updateMany.mockResolvedValue({ count: 1 })
    prismaMock.document.findUnique.mockResolvedValue({ ...row, title: 'Renamed' })

    const result = await documentRepository.updateForUser('doc-1', 'user-1', {
      title: 'Renamed',
    })

    expect(prismaMock.document.updateMany).toHaveBeenCalledWith({
      where: { id: 'doc-1', userId: 'user-1' },
      data: { title: 'Renamed' },
    })
    expect(result?.title).toBe('Renamed')
  })

  it('omits undefined fields from the update payload', async () => {
    prismaMock.document.updateMany.mockResolvedValue({ count: 1 })
    prismaMock.document.findUnique.mockResolvedValue(row)

    await documentRepository.updateForUser('doc-1', 'user-1', { contentJson: '{}' })

    expect(prismaMock.document.updateMany).toHaveBeenCalledWith({
      where: { id: 'doc-1', userId: 'user-1' },
      data: { contentJson: '{}' },
    })
  })
})

describe('documentRepository.deleteForUser', () => {
  it('returns true when a row was deleted', async () => {
    prismaMock.document.deleteMany.mockResolvedValue({ count: 1 })

    await expect(documentRepository.deleteForUser('doc-1', 'user-1')).resolves.toBe(true)
    expect(prismaMock.document.deleteMany).toHaveBeenCalledWith({
      where: { id: 'doc-1', userId: 'user-1' },
    })
  })

  it('returns false when nothing matched', async () => {
    prismaMock.document.deleteMany.mockResolvedValue({ count: 0 })

    await expect(documentRepository.deleteForUser('doc-1', 'user-2')).resolves.toBe(false)
  })
})
