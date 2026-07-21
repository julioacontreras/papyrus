import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config/database.js', () => {
  const prisma = {
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  }
  return { prisma }
})

import { prisma } from '../config/database.js'
import { refreshTokenRepository } from './refresh-token.repository.js'

const db = vi.mocked(prisma, true)

const NOW = new Date('2026-07-21T12:00:00Z')
const FUTURE = new Date('2026-08-21T12:00:00Z')
const PAST = new Date('2026-06-21T12:00:00Z')

beforeEach(() => {
  db.refreshToken.create.mockReset()
  db.refreshToken.findUnique.mockReset()
  db.refreshToken.updateMany.mockReset()
  db.refreshToken.deleteMany.mockReset()
  // The transaction callback runs against the same mock client.
  vi.mocked(prisma.$transaction).mockImplementation(async (fn: never) =>
    (fn as (tx: typeof prisma) => Promise<unknown>)(prisma),
  )
})

describe('issue', () => {
  it('starts a new family when none is given', async () => {
    db.refreshToken.create.mockResolvedValue({} as never)

    await refreshTokenRepository.issue({ userId: 'u1', tokenHash: 'hash', expiresAt: FUTURE })

    const data = db.refreshToken.create.mock.calls[0]?.[0]?.data
    expect(data?.familyId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('threads an existing family through rotation', async () => {
    db.refreshToken.create.mockResolvedValue({} as never)

    await refreshTokenRepository.issue({
      userId: 'u1',
      tokenHash: 'hash',
      expiresAt: FUTURE,
      familyId: 'fam-1',
    })

    expect(db.refreshToken.create.mock.calls[0]?.[0]?.data.familyId).toBe('fam-1')
  })
})

describe('consume', () => {
  it('reports invalid for an unknown token and changes nothing', async () => {
    db.refreshToken.findUnique.mockResolvedValue(null)

    await expect(refreshTokenRepository.consume('hash', NOW)).resolves.toEqual({
      status: 'invalid',
    })
    expect(db.refreshToken.updateMany).not.toHaveBeenCalled()
  })

  it('burns the whole family when a revoked token is replayed', async () => {
    db.refreshToken.findUnique.mockResolvedValue({
      id: 't1',
      userId: 'u1',
      familyId: 'fam-1',
      expiresAt: FUTURE,
      revokedAt: PAST,
    } as never)
    db.refreshToken.updateMany.mockResolvedValue({ count: 2 } as never)

    await expect(refreshTokenRepository.consume('hash', NOW)).resolves.toEqual({
      status: 'reuse_detected',
      userId: 'u1',
      familyId: 'fam-1',
    })
    expect(db.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: NOW },
    })
  })

  it('reports invalid for an expired token', async () => {
    db.refreshToken.findUnique.mockResolvedValue({
      id: 't1',
      userId: 'u1',
      familyId: 'fam-1',
      expiresAt: PAST,
      revokedAt: null,
    } as never)

    await expect(refreshTokenRepository.consume('hash', NOW)).resolves.toEqual({
      status: 'invalid',
    })
  })

  it('loses the race when another request already claimed the token', async () => {
    db.refreshToken.findUnique.mockResolvedValue({
      id: 't1',
      userId: 'u1',
      familyId: 'fam-1',
      expiresAt: FUTURE,
      revokedAt: null,
    } as never)
    db.refreshToken.updateMany.mockResolvedValue({ count: 0 } as never)

    await expect(refreshTokenRepository.consume('hash', NOW)).resolves.toEqual({
      status: 'invalid',
    })
  })

  it('claims a valid token exactly once', async () => {
    db.refreshToken.findUnique.mockResolvedValue({
      id: 't1',
      userId: 'u1',
      familyId: 'fam-1',
      expiresAt: FUTURE,
      revokedAt: null,
    } as never)
    db.refreshToken.updateMany.mockResolvedValue({ count: 1 } as never)

    await expect(refreshTokenRepository.consume('hash', NOW)).resolves.toEqual({
      status: 'ok',
      userId: 'u1',
      familyId: 'fam-1',
    })
    // The guarded update is what makes double-spending impossible.
    expect(db.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 't1', revokedAt: null },
      data: { revokedAt: NOW },
    })
  })
})

describe('revokeFamilyByTokenHash', () => {
  it('returns false for an unknown token', async () => {
    db.refreshToken.findUnique.mockResolvedValue(null)
    await expect(refreshTokenRepository.revokeFamilyByTokenHash('hash', NOW)).resolves.toBe(false)
  })

  it('revokes the live tokens of the family', async () => {
    db.refreshToken.findUnique.mockResolvedValue({ familyId: 'fam-1' } as never)
    db.refreshToken.updateMany.mockResolvedValue({ count: 1 } as never)

    await expect(refreshTokenRepository.revokeFamilyByTokenHash('hash', NOW)).resolves.toBe(true)
    expect(db.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: NOW },
    })
  })
})

describe('revokeAllForUser', () => {
  it('returns the number of sessions revoked', async () => {
    db.refreshToken.updateMany.mockResolvedValue({ count: 4 } as never)
    await expect(refreshTokenRepository.revokeAllForUser('u1', NOW)).resolves.toBe(4)
  })
})

describe('deleteExpired', () => {
  it('deletes only rows past their expiry', async () => {
    db.refreshToken.deleteMany.mockResolvedValue({ count: 7 } as never)

    await expect(refreshTokenRepository.deleteExpired(NOW)).resolves.toBe(7)
    expect(db.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lte: NOW } },
    })
  })
})
