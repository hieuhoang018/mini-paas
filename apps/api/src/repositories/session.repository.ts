import { recordAuditEvent, type PrismaClient, type Session, type User } from "@minipaas/db";

export type SessionWithUser = Session & { user: User };

export interface SessionRepository {
  findByTokenHash(tokenHash: Uint8Array<ArrayBuffer>): Promise<SessionWithUser | null>;
  touch(id: string, at: Date): Promise<void>;
  /** Deletes without auditing (expired or invalid sessions). */
  delete(id: string): Promise<void>;
  /** Sign-out: deletes the session and records `auth.signed_out` in one transaction. */
  signOut(session: Pick<Session, "id" | "userId">): Promise<void>;
  /** Removes sessions past their absolute expiry or idle since `idleBefore`. */
  deleteExpired(now: Date, idleBefore: Date): Promise<number>;
}

export function createSessionRepository(prisma: PrismaClient): SessionRepository {
  return {
    findByTokenHash: (tokenHash) =>
      prisma.session.findUnique({ where: { tokenHash }, include: { user: true } }),

    async touch(id, at) {
      await prisma.session.updateMany({ where: { id }, data: { lastSeenAt: at } });
    },

    async delete(id) {
      await prisma.session.deleteMany({ where: { id } });
    },

    async signOut({ id, userId }) {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.session.deleteMany({ where: { id } });
        if (count > 0) {
          await recordAuditEvent(tx, { action: "auth.signed_out", actorId: userId });
        }
      });
    },

    async deleteExpired(now, idleBefore) {
      const { count } = await prisma.session.deleteMany({
        where: { OR: [{ expiresAt: { lte: now } }, { lastSeenAt: { lt: idleBefore } }] },
      });
      return count;
    },
  };
}
