import { uniqueViolationConstraint, type PrismaClient } from "@minipaas/db";

export type ClaimDevDataResult =
  | { ok: true; projects: number; installations: number }
  | { ok: false; reason: "no_dev_admin" | "no_such_user" | "user_disabled" | "slug_clash" };

export interface DevDataRepository {
  /**
   * Moves the dev admin's projects and GitHub installations to the user who signs in with
   * `githubLogin`, in one transaction. Audit history keeps its original actors.
   */
  claim(devAdminEmail: string, githubLogin: string): Promise<ClaimDevDataResult>;
}

export function createDevDataRepository(prisma: PrismaClient): DevDataRepository {
  return {
    async claim(devAdminEmail, githubLogin) {
      const devAdmin = await prisma.user.findUnique({ where: { email: devAdminEmail } });
      if (!devAdmin) return { ok: false, reason: "no_dev_admin" };
      const identity = await prisma.identity.findFirst({
        where: { provider: "GITHUB", providerLogin: githubLogin.toLowerCase() },
        include: { user: true },
      });
      if (!identity) return { ok: false, reason: "no_such_user" };
      if (identity.user.disabledAt) return { ok: false, reason: "user_disabled" };
      const to = identity.userId;
      try {
        return await prisma.$transaction(async (tx) => {
          const projects = await tx.project.updateMany({
            where: { ownerId: devAdmin.id },
            data: { ownerId: to },
          });
          const installations = await tx.githubInstallation.updateMany({
            where: { ownerId: devAdmin.id },
            data: { ownerId: to },
          });
          return { ok: true, projects: projects.count, installations: installations.count };
        });
      } catch (err) {
        if (uniqueViolationConstraint(err) === "projects_owner_id_slug_key") {
          return { ok: false, reason: "slug_clash" };
        }
        throw err;
      }
    },
  };
}
