import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config/database.js', () => ({
  prisma: {
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}))

import { prisma } from '../config/database.js'
import { normalizeEmail, userRepository } from './user.repository.js'

const db = vi.mocked(prisma, true)

const row = {
  id: 'u1',
  email: 'a@b.com',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  typeSubscription: 'FREE',
}

beforeEach(() => {
  db.user.create.mockReset()
  db.user.findUnique.mockReset()
  db.user.update.mockReset()
  db.user.delete.mockReset()
})

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  A@B.Com ')).toBe('a@b.com')
  })
})

describe('userRepository', () => {
  it('creates with a normalized email and never selects the hash back', async () => {
    db.user.create.mockResolvedValue(row as never)

    await userRepository.create({ email: ' New@User.COM ', passwordHash: 'hash' })

    const call = db.user.create.mock.calls[0]?.[0]
    expect(call?.data.email).toBe('new@user.com')
    expect(call?.select).not.toHaveProperty('passwordHash')
  })

  it('finds by id', async () => {
    db.user.findUnique.mockResolvedValue(row as never)
    await expect(userRepository.findById('u1')).resolves.toEqual(row)
  })

  it('finds by normalized email', async () => {
    db.user.findUnique.mockResolvedValue(row as never)

    await userRepository.findByEmail(' A@B.com ')

    expect(db.user.findUnique.mock.calls[0]?.[0]?.where).toEqual({ email: 'a@b.com' })
  })

  it('only findByEmailWithHash selects the password hash', async () => {
    db.user.findUnique.mockResolvedValue({ ...row, passwordHash: 'hash' } as never)

    await userRepository.findByEmailWithHash('a@b.com')

    expect(db.user.findUnique.mock.calls[0]?.[0]?.select).toHaveProperty('passwordHash', true)
  })

  it('answers existence with a boolean', async () => {
    db.user.findUnique.mockResolvedValueOnce({ id: 'u1' } as never)
    await expect(userRepository.existsByEmail('a@b.com')).resolves.toBe(true)

    db.user.findUnique.mockResolvedValueOnce(null)
    await expect(userRepository.existsByEmail('ghost@b.com')).resolves.toBe(false)
  })

  it('setTier writes the tier for the given user', async () => {
    db.user.update.mockResolvedValue({ ...row, typeSubscription: 'PRO' } as never)

    const updated = await userRepository.setTier('u1', 'PRO')

    expect(db.user.update.mock.calls[0]?.[0]).toMatchObject({
      where: { id: 'u1' },
      data: { typeSubscription: 'PRO' },
    })
    expect(updated.typeSubscription).toBe('PRO')
  })

  it('deletes by id', async () => {
    db.user.delete.mockResolvedValue(row as never)
    await userRepository.deleteById('u1')
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } })
  })
})
