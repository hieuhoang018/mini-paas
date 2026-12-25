import {
  recordAuditEvent,
  type Identity,
  type Prisma,
  type PrismaClient,
  type User,
  type UserRole,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";

export type UserWithIdentities = User & {
  identities: Array<Pick<Identity, "provider" | "providerLogin" | "lastSignInAt">>;
};

export interface UserRepository {
  /** Dev auth: creates the local admin if missing; returns the existing row otherwise. */
  ensureByEmail(email: string): Promise<User>;
  list(): Promise<UserWithIdentities[]>;
  findById(id: string): Promise<UserWithIdentities | null>;
  /** Throws LAST_ADMIN when this would leave no active admin. Audited. */
  changeRole(userId: string, role: UserRole, actorId: string): Promise<UserWithIdentities>;
  /**
   * Disabling deletes the user's sessions in the same transaction (signed out everywhere) and
   * throws LAST_ADMIN for the last active admin. Audited.
   */
  setDisabled(
    userId: string,
    disabled: boolean,
    actorId: string,
    now: Date,
  ): Promise<UserWithIdentities>;
}

const withIdentities = {
  identities: {
    select: { provider: true, providerLogin: true, lastSignInAt: true },
    orderBy: { createdAt: "asc" as const },
  },
};

/**
 * Locks every active admin row, then fails if `userId` is the only one. Locking makes two
 * concurrent demotions of the last two admins wait for each other instead of both passing.
 */
async function assertNotLastAdmin(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const admins = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id::text AS id FROM users WHERE role = 'ADMIN' AND disabled_at IS NULL FOR UPDATE`;
  if (admins.length === 1 && admins[0]?.id === userId) {
    throw new ConflictError("LAST_ADMIN", "MiniPaaS needs at least one active admin");
  }
}

export function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    ensureByEmail: (email) =>
      prisma.user.upsert({ where: { email }, update: {}, create: { email, role: "ADMIN" } }),

    list: () => prisma.user.findMany({ include: withIdentities, orderBy: { createdAt: "asc" } }),

    findById: (id) => prisma.user.findUnique({ where: { id }, include: withIdentities }),

    changeRole: (userId, role, actorId) =>
      prisma.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (user.role === role)
          return tx.user.findUniqueOrThrow({ where: { id: userId }, include: withIdentities });
        if (user.role === "ADMIN" && !user.disabledAt) await assertNotLastAdmin(tx, userId);
        const updated = await tx.user.update({
          where: { id: userId },
          data: { role },
          include: withIdentities,
        });
        await recordAuditEvent(tx, {
          action: "user.role_changed",
          actorId,
          metadata: { userId, from: user.role, to: role },
        });
        return updated;
      }),

    setDisabled: (userId, disabled, actorId, now) =>
      prisma.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (Boolean(user.disabledAt) === disabled) {
          return tx.user.findUniqueOrThrow({ where: { id: userId }, include: withIdentities });
        }
        if (disabled && user.role === "ADMIN") await assertNotLastAdmin(tx, userId);
        const updated = await tx.user.update({
          where: { id: userId },
          data: { disabledAt: disabled ? now : null },
          include: withIdentities,
        });
        if (disabled) await tx.session.deleteMany({ where: { userId } });
        await recordAuditEvent(tx, {
          action: disabled ? "user.disabled" : "user.enabled",
          actorId,
          metadata: { userId },
        });
        return updated;
      }),
  };
}
