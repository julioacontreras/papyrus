import { randomUUID } from 'node:crypto'
import { prisma } from '../config/database.js'

/**
 * Refresh-token storage and the rotation primitive.
 *
 * The security property this file exists to provide: a refresh token is
 * usable exactly once. Presenting one that has already been rotated is the
 * signature of a stolen token being replayed, and the response is to revoke
 * the entire family — both the thief's chain and the victim's — forcing a
 * re-login rather than letting the attacker ride along indefinitely.
 */

export interface RefreshTokenRow {
  id: string
  userId: string
  tokenHash: string
  familyId: string
  expiresAt: Date
  revokedAt: Date | null
}

export type RotateOutcome =
  /** Token was valid and unused: the caller may mint the next one. */
  | { status: 'ok'; userId: string; familyId: string }
  /** Token was already used. The whole family is now revoked. */
  | { status: 'reuse_detected'; userId: string; familyId: string }
  /** Unknown or expired. Nothing was changed. */
  | { status: 'invalid' }

export const refreshTokenRepository = {
  /**
   * Issues a token row. Omitting `familyId` starts a new family, which is
   * what login and register do; rotation passes the existing one through.
   */
  async issue(input: {
    userId: string
    tokenHash: string
    expiresAt: Date
    familyId?: string
  }): Promise<RefreshTokenRow> {
    return prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId ?? randomUUID(),
        expiresAt: input.expiresAt,
      },
      select: {
        id: true,
        userId: true,
        tokenHash: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
      },
    })
  },

  /**
   * Consumes a token: validates, marks revoked, and reports what happened —
   * all inside one transaction, so two concurrent refreshes with the same
   * token cannot both come away thinking they won.
   */
  async consume(tokenHash: string, now: Date = new Date()): Promise<RotateOutcome> {
    return prisma.$transaction(async (tx) => {
      const token = await tx.refreshToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, familyId: true, expiresAt: true, revokedAt: true },
      })

      if (token === null) return { status: 'invalid' }

      if (token.revokedAt !== null) {
        // Replay. Burn the family — including tokens issued after this one,
        // which is what actually locks the attacker out.
        await tx.refreshToken.updateMany({
          where: { familyId: token.familyId, revokedAt: null },
          data: { revokedAt: now },
        })
        return { status: 'reuse_detected', userId: token.userId, familyId: token.familyId }
      }

      if (token.expiresAt <= now) return { status: 'invalid' }

      // Guarded update: `revokedAt: null` in the where clause means a racing
      // request updates zero rows and loses.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: token.id, revokedAt: null },
        data: { revokedAt: now },
      })
      if (claimed.count === 0) return { status: 'invalid' }

      return { status: 'ok', userId: token.userId, familyId: token.familyId }
    })
  },

  /** Logout: revoke this token's chain only, leaving other devices signed in. */
  async revokeFamilyByTokenHash(tokenHash: string, now: Date = new Date()): Promise<boolean> {
    const token = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { familyId: true },
    })
    if (token === null) return false

    await prisma.refreshToken.updateMany({
      where: { familyId: token.familyId, revokedAt: null },
      data: { revokedAt: now },
    })
    return true
  },

  /** "Sign out everywhere", and the response to a password change. */
  async revokeAllForUser(userId: string, now: Date = new Date()): Promise<number> {
    const result = await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    })
    return result.count
  },

  /**
   * Housekeeping. Revoked rows are kept until expiry on purpose: deleting on
   * revoke would turn a replayed token into "unknown" instead of "reuse", and
   * the detection above would go silent.
   */
  async deleteExpired(now: Date = new Date()): Promise<number> {
    const result = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lte: now } } })
    return result.count
  },
}
