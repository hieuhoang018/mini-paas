import { recordAuditEvent, type PrismaClient } from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import { NotFoundError } from "../errors/not-found.error.js";

/** Jobs still waiting or running; a new request reuses one instead of queueing another. */
const ACTIVE_JOB_STATUSES = ["PENDING", "CLAIMED"] as const;
const ACTIVE_DEPLOYMENT_STATUSES = ["QUEUED", "APPLYING"] as const;

export interface DeletionRepository {
  /**
   * Atomically marks the app DELETING and queues a DELETE_APPLICATION job (or returns the
   * one already queued). Rejects while a deployment is in progress.
   */
  requestApplicationDeletion(applicationId: string, requestedById: string): Promise<string>;
  /**
   * Atomically marks the project DELETING and queues a DELETE_PROJECT job (or returns the
   * one already queued). Rejects while the project still has apps.
   */
  requestProjectDeletion(projectId: string, requestedById: string): Promise<string>;
}

export function createDeletionRepository(prisma: PrismaClient): DeletionRepository {
  return {
    requestApplicationDeletion: (applicationId, requestedById) =>
      prisma.$transaction(async (tx) => {
        // Same row lock as queueing a deploy, so deletes and deploys can't interleave.
        const [locked] = await tx.$queryRaw<Array<{ projectId: string }>>`
          SELECT project_id AS "projectId" FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;
        if (!locked) throw new NotFoundError("Application");

        const existing = await tx.job.findFirst({
          where: {
            kind: "DELETE_APPLICATION",
            applicationId,
            status: { in: [...ACTIVE_JOB_STATUSES] },
          },
        });
        if (existing) return existing.id;

        const deploying = await tx.deployment.count({
          where: { applicationId, status: { in: [...ACTIVE_DEPLOYMENT_STATUSES] } },
        });
        if (deploying > 0) {
          throw new ConflictError(
            "DEPLOYMENT_IN_PROGRESS",
            "This app has a deployment in progress; wait for it to finish before deleting",
          );
        }

        const project = await tx.project.findUniqueOrThrow({ where: { id: locked.projectId } });
        const app = await tx.application.update({
          where: { id: applicationId },
          data: { status: "DELETING" },
        });
        const job = await tx.job.create({
          data: {
            kind: "DELETE_APPLICATION",
            projectId: project.id,
            applicationId,
            namespace: project.namespaceName,
            requestedById,
          },
        });
        await recordAuditEvent(tx, {
          action: "application.deletion_requested",
          actorId: requestedById,
          projectId: project.id,
          applicationId,
          metadata: { slug: app.slug },
        });
        return job.id;
      }),

    requestProjectDeletion: (projectId, requestedById) =>
      prisma.$transaction(async (tx) => {
        // Blocks concurrent app creation, which takes a shared lock on the project row.
        const [locked] = await tx.$queryRaw<Array<{ namespace: string }>>`
          SELECT namespace_name AS namespace FROM projects WHERE id = ${projectId}::uuid FOR UPDATE`;
        if (!locked) throw new NotFoundError("Project");

        const existing = await tx.job.findFirst({
          where: { kind: "DELETE_PROJECT", projectId, status: { in: [...ACTIVE_JOB_STATUSES] } },
        });
        if (existing) return existing.id;

        const apps = await tx.application.count({ where: { projectId } });
        if (apps > 0) {
          throw new ConflictError(
            "PROJECT_NOT_EMPTY",
            `Delete the project's ${apps} app${apps === 1 ? "" : "s"} first`,
          );
        }

        const project = await tx.project.update({
          where: { id: projectId },
          data: { status: "DELETING" },
        });
        const job = await tx.job.create({
          data: { kind: "DELETE_PROJECT", projectId, namespace: locked.namespace, requestedById },
        });
        await recordAuditEvent(tx, {
          action: "project.deletion_requested",
          actorId: requestedById,
          projectId,
          metadata: { slug: project.slug },
        });
        return job.id;
      }),
  };
}
