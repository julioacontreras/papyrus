import { prisma } from '../config/database.js'
import type { SubscriptionTier } from '../shared/constants.js'

/**
 * The only place that reads the User table. Every method that returns a user
 * for external consumption goes through the model's mapper; the one method
 * that exposes `passwordHash` is named so that its purpose is unmistakable
 * and its single call site is the login path.
 */

export interface UserRow {
  id: string
  email: string
  createdAt: Date
  /** Widened to string on purpose: validated by parseSubscriptionTier on the way out. */
  typeSubscription: string
}

/** Emails are stored and compared lowercased so `A@b.com` cannot register twice. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export const userRepository = {
  async create(input: { email: string; passwordHash: string }): Promise<UserRow> {
    const user = await prisma.user.create({
      data: { email: normalizeEmail(input.email), passwordHash: input.passwordHash },
      select: { id: true, email: true, createdAt: true, typeSubscription: true },
    })
    return user
  },

  async findById(id: string): Promise<UserRow | null> {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, createdAt: true, typeSubscription: true },
    })
  },

  async findByEmail(email: string): Promise<UserRow | null> {
    return prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, email: true, createdAt: true, typeSubscription: true },
    })
  },

  /** Login only. The hash is returned so it can be verified, never returned onward. */
  async findByEmailWithHash(
    email: string,
  ): Promise<(UserRow & { passwordHash: string }) | null> {
    return prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: {
        id: true,
        email: true,
        createdAt: true,
        typeSubscription: true,
        passwordHash: true,
      },
    })
  },

  async existsByEmail(email: string): Promise<boolean> {
    const found = await prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true },
    })
    return found !== null
  },

  /**
   * The only writer of typeSubscription. Typed to SubscriptionTier so no
   * caller can persist a tier outside the union, which is the guarantee the
   * missing database enum would otherwise have given.
   */
  async setTier(id: string, tier: SubscriptionTier): Promise<UserRow> {
    return prisma.user.update({
      where: { id },
      data: { typeSubscription: tier },
      select: { id: true, email: true, createdAt: true, typeSubscription: true },
    })
  },

  /** Cascades to refresh tokens via the schema relation. */
  async deleteById(id: string): Promise<void> {
    await prisma.user.delete({ where: { id } })
  },
}
