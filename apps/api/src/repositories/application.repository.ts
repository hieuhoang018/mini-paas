import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type Application,
  type PrismaClient,
} from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { DeploymentWithBuild } from "./deployment.repository.js";
import type { NewApplication } from "../types/application.types.js";
import { projectScope, type Viewer } from "../utils/access.js";

export type ApplicationWithLatest = Application & {
  latestDeployment: DeploymentWithBuild | null;
};
/** An app as seen by a viewer, with its project's owner (for owner-only changes). */
export type VisibleApplication = ApplicationWithLatest & { ownerId: string };

export interface ApplicationRepository {
  /** `actorId`: the user creating it, for the audit trail. */
  create(data: NewApplication, actorId: string): Promise<Application>;
  listByProject(projectId: string): Promise<ApplicationWithLatest[]>;
  /** Null when the app doesn't exist or the viewer may not see its project (admins see all). */
  findVisible(id: string, viewer: Viewer): Promise<VisibleApplication | null>;
}

const withLatestDeployment = {
  deployments: {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    take: 1,
    include: { build: { select: { id: true, commitMessage: true, runUrl: true } } },
  },
};

function flatten(app: Application & { deployments: DeploymentWithBuild[] }): ApplicationWithLatest {
  const { deployments, ...rest } = app;
  return { ...rest, latestDeployment: deployments[0] ?? null };
}

export function createApplicationRepository(prisma: PrismaClient): ApplicationRepository {
  return {
    async create({ image, source, ...data }, actorId) {
      try {
        return await prisma.$transaction(async (tx) => {
          // Shared lock: waits for (and is blocked by) a concurrent project deletion request.
          const [project] = await tx.$queryRaw<Array<{ status: string }>>`
            SELECT status::text AS status FROM projects WHERE id = ${data.projectId}::uuid FOR SHARE`;
          if (project?.status === "DELETING") {
            throw new ConflictError("PROJECT_DELETING", "This project is being deleted");
          }
          const app = await tx.application.create({
            data: { ...data, ...source, imageReference: image },
          });
          await recordAuditEvent(tx, {
            action: "application.created",
            actorId,
            projectId: app.projectId,
            applicationId: app.id,
            metadata: {
              name: app.name,
              slug: app.slug,
              image,
              hostname: app.hostname,
              ...(source
                ? { repository: source.githubRepoFullName, branch: source.githubBranch }
                : {}),
            },
          });
          return app;
        });
      } catch (err) {
        const constraint = uniqueViolationConstraint(err);
        if (constraint === "applications_project_id_slug_key") {
          throw new ConflictError(
            "SLUG_TAKEN",
            `This project already has an app with slug "${data.slug}"`,
          );
        }
        if (constraint === "applications_hostname_key") {
          throw new ConflictError(
            "HOSTNAME_TAKEN",
            `Hostname "${data.hostname}" is already used by another app; choose a different slug`,
          );
        }
        throw err;
      }
    },

    async listByProject(projectId) {
      const apps = await prisma.application.findMany({
        where: { projectId },
        orderBy: { createdAt: "asc" },
        include: withLatestDeployment,
      });
      return apps.map(flatten);
    },

    async findVisible(id, viewer) {
      const app = await prisma.application.findFirst({
        where: { id, project: projectScope(viewer) },
        include: { ...withLatestDeployment, project: { select: { ownerId: true } } },
      });
      if (!app) return null;
      const { project, ...rest } = app;
      return { ...flatten(rest), ownerId: project.ownerId };
    },
  };
}
