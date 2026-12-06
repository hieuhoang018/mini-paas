import { recordAuditEvent, type GithubInstallation, type PrismaClient } from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";

export interface LinkInstallationInput {
  githubInstallationId: bigint;
  ownerId: string;
  accountLogin: string;
  accountType: string;
  suspendedAt: Date | null;
}

export interface GithubInstallationRepository {
  /**
   * Links an installation to its owner (idempotent for the same owner; account details are
   * refreshed). Rejects one already linked to another user. `created` is false on a repeat.
   */
  link(
    input: LinkInstallationInput,
  ): Promise<{ installation: GithubInstallation; created: boolean }>;
  /** Installations of this owner that haven't been removed, oldest first. */
  listActiveByOwner(ownerId: string): Promise<GithubInstallation[]>;
  /** Null when missing, removed, or someone else's. */
  findActiveForOwner(id: string, ownerId: string): Promise<GithubInstallation | null>;
}

export function createGithubInstallationRepository(
  prisma: PrismaClient,
): GithubInstallationRepository {
  return {
    link: (input) =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.githubInstallation.findUnique({
          where: { githubInstallationId: input.githubInstallationId },
        });
        if (existing && existing.ownerId !== input.ownerId && existing.removedAt === null) {
          throw new ConflictError(
            "INSTALLATION_LINKED_ELSEWHERE",
            "This GitHub installation is already linked to another MiniPaaS user",
          );
        }
        const details = {
          ownerId: input.ownerId,
          accountLogin: input.accountLogin,
          accountType: input.accountType,
          suspendedAt: input.suspendedAt,
          removedAt: null,
        };
        const installation = await tx.githubInstallation.upsert({
          where: { githubInstallationId: input.githubInstallationId },
          create: { githubInstallationId: input.githubInstallationId, ...details },
          update: details,
        });

        const created =
          !existing || existing.removedAt !== null || existing.ownerId !== input.ownerId;
        if (created) {
          await recordAuditEvent(tx, {
            action: "github.installation_linked",
            actorId: input.ownerId,
            metadata: {
              githubInstallationId: input.githubInstallationId.toString(),
              account: input.accountLogin,
            },
          });
        }
        return { installation, created };
      }),

    listActiveByOwner: (ownerId) =>
      prisma.githubInstallation.findMany({
        where: { ownerId, removedAt: null },
        orderBy: { createdAt: "asc" },
      }),

    findActiveForOwner: (id, ownerId) =>
      prisma.githubInstallation.findFirst({ where: { id, ownerId, removedAt: null } }),
  };
}
