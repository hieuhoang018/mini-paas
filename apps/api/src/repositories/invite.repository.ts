import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type Invite,
  type PrismaClient,
  type User,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { NewInvite } from "../types/auth.types.js";

export type InviteWithInviter = Invite & {
  invitedBy: Pick<User, "id" | "email" | "displayName">;
};

export interface InviteRepository {
  /** Pending (unexpired) invites, newest first. */
  listPending(now: Date): Promise<InviteWithInviter[]>;
  /**
   * Fails with ALREADY_A_USER when that account already signs in, INVITE_EXISTS when a
   * pending invite exists. An expired invite for the same account is replaced. Audited.
   */
  create(invite: NewInvite, now: Date): Promise<InviteWithInviter>;
  /** False when there was no such invite. Audited. */
  revoke(id: string, actorId: string): Promise<boolean>;
}

const withInviter = { invitedBy: { select: { id: true, email: true, displayName: true } } };

export function createInviteRepository(prisma: PrismaClient): InviteRepository {
  return {
    listPending: (now) =>
      prisma.invite.findMany({
        where: { expiresAt: { gt: now } },
        include: withInviter,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),

    async create(invite, now) {
      const key = { provider: invite.provider, providerUserId: invite.providerUserId };
      try {
        return await prisma.$transaction(async (tx) => {
          if (await tx.identity.findUnique({ where: { provider_providerUserId: key } })) {
            throw new ConflictError("ALREADY_A_USER", `${invite.login} can already sign in`);
          }
          await tx.invite.deleteMany({ where: { ...key, expiresAt: { lte: now } } });
          const created = await tx.invite.create({
            data: {
              ...key,
              providerLogin: invite.login,
              role: invite.role,
              invitedById: invite.invitedById,
              createdAt: now,
              expiresAt: invite.expiresAt,
            },
            include: withInviter,
          });
          await recordAuditEvent(tx, {
            action: "user.invited",
            actorId: invite.invitedById,
            metadata: { provider: invite.provider, login: invite.login, role: invite.role },
          });
          return created;
        });
      } catch (err) {
        if (uniqueViolationConstraint(err) === "invites_provider_provider_user_id_key") {
          throw new ConflictError("INVITE_EXISTS", `${invite.login} already has a pending invite`);
        }
        throw err;
      }
    },

    revoke: (id, actorId) =>
      prisma.$transaction(async (tx) => {
        const invite = await tx.invite.findUnique({ where: { id } });
        if (!invite) return false;
        await tx.invite.delete({ where: { id } });
        await recordAuditEvent(tx, {
          action: "user.invite_revoked",
          actorId,
          metadata: { provider: invite.provider, login: invite.providerLogin },
        });
        return true;
      }),
  };
}
