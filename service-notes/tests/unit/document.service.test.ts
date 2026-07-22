import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRow } from '../../src/models/document.model.js'
import { AppError } from '../../src/shared/errors/AppError.js'
import { NotFoundError } from '../../src/shared/errors/NotFoundError.js'

vi.mock('../../src/repositories/document.repository.js', () => ({
  documentRepository: {
    create: vi.fn(),
    countByUser: vi.fn(),
    listByUser: vi.fn(),
    findByIdForUser: vi.fn(),
    updateForUser: vi.fn(),
    deleteForUser: vi.fn(),
  },
}))

const { documentRepository } = await import('../../src/repositories/document.repository.js')
const { documentService } = await import('../../src/services/document.service.js')

const repo = vi.mocked(documentRepository)

const row: DocumentRow = {
  id: 'doc-1',
  userId: 'user-1',
  title: 'Untitled',
  contentJson: '{}',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
}

const publicShape = {
  id: 'doc-1',
  title: 'Untitled',
  contentJson: '{}',
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('documentService.create', () => {
  it('creates for the given user and returns the public shape', async () => {
    repo.create.mockResolvedValue(row)

    const result = await documentService.create('user-1', { title: 'Untitled' })

    expect(repo.create).toHaveBeenCalledWith({ userId: 'user-1', title: 'Untitled' })
    expect(result).toEqual(publicShape)
    expect(result).not.toHaveProperty('userId')
  })

  it('never counts when no limit is given', async () => {
    repo.create.mockResolvedValue(row)

    await documentService.create('user-1', {})

    expect(repo.countByUser).not.toHaveBeenCalled()
  })

  it('creates when the caller is under the limit', async () => {
    repo.countByUser.mockResolvedValue(0)
    repo.create.mockResolvedValue(row)

    await expect(documentService.create('user-1', {}, 1)).resolves.toEqual(publicShape)
    expect(repo.countByUser).toHaveBeenCalledWith('user-1')
  })

  it('throws DOCUMENT_LIMIT_REACHED when the caller is at the limit', async () => {
    repo.countByUser.mockResolvedValue(1)

    const attempt = documentService.create('user-1', {}, 1)
    await expect(attempt).rejects.toMatchObject({
      status: 403,
      code: 'DOCUMENT_LIMIT_REACHED',
    })
    await expect(documentService.create('user-1', {}, 1)).rejects.toBeInstanceOf(AppError)
    expect(repo.create).not.toHaveBeenCalled()
  })
})

describe('documentService.list', () => {
  it('returns the summaries from the repository', async () => {
    const summaries = [
      { id: 'doc-1', title: 'Untitled', createdAt: row.createdAt, updatedAt: row.updatedAt },
    ]
    repo.listByUser.mockResolvedValue(summaries)

    await expect(documentService.list('user-1')).resolves.toEqual(summaries)
    expect(repo.listByUser).toHaveBeenCalledWith('user-1')
  })
})

describe('documentService.getById', () => {
  it('returns the public document when the row exists', async () => {
    repo.findByIdForUser.mockResolvedValue(row)

    await expect(documentService.getById('user-1', 'doc-1')).resolves.toEqual(publicShape)
    expect(repo.findByIdForUser).toHaveBeenCalledWith('doc-1', 'user-1')
  })

  it('throws NotFoundError when the repository returns null', async () => {
    repo.findByIdForUser.mockResolvedValue(null)

    await expect(documentService.getById('user-1', 'missing')).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })
})

describe('documentService.update', () => {
  it('returns the updated public document', async () => {
    repo.updateForUser.mockResolvedValue({ ...row, title: 'Renamed' })

    const result = await documentService.update('user-1', 'doc-1', { title: 'Renamed' })

    expect(repo.updateForUser).toHaveBeenCalledWith('doc-1', 'user-1', { title: 'Renamed' })
    expect(result.title).toBe('Renamed')
    expect(result).not.toHaveProperty('userId')
  })

  it('throws NotFoundError when nothing was updated', async () => {
    repo.updateForUser.mockResolvedValue(null)

    await expect(
      documentService.update('user-1', 'missing', { title: 'Renamed' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('documentService.remove', () => {
  it('resolves when a row was deleted', async () => {
    repo.deleteForUser.mockResolvedValue(true)

    await expect(documentService.remove('user-1', 'doc-1')).resolves.toBeUndefined()
    expect(repo.deleteForUser).toHaveBeenCalledWith('doc-1', 'user-1')
  })

  it('throws NotFoundError when nothing was deleted', async () => {
    repo.deleteForUser.mockResolvedValue(false)

    await expect(documentService.remove('user-1', 'missing')).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })
})
