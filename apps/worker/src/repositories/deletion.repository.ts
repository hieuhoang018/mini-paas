import { recordAuditEvent, type PrismaClient } from "@minipaas/db";
import type { DeploymentFailure } from "../types/failure.types.js";
import type { DeleteApplicationJob, DeleteJob, DeleteProjectJob } from "../types/job.types.js";
import { updateFencedJob } from "./job-fence.js";

/** DB side of deletions, each in a transaction with a fenced job update. */
export interface DeletionRepository {
  /** Job DONE and the app row removed (its deployments and their jobs cascade). */
  finishApplicationDeletion(job: DeleteApplicationJob): Promise<void>;
  /** Job DONE and the project row removed. */
  finishProjectDeletion(job: DeleteProjectJob): Promise<void>;
  /** Job FAILED. The app/project stays DELETING; a new DELETE request queues a fresh job. */
  markFailed(job: DeleteJob, failure: Pick<DeploymentFailure, "code">): Promise<void>;
}

export function createDeletionRepository(prisma: PrismaClient): DeletionRepository {
  return {
    finishApplicationDeletion: (job) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, { status: "DONE", lockedUntil: null });
        const app = await tx.application.findUnique({ where: { id: job.applicationId } });
        // deleteMany: a no-op if an earlier attempt already removed the row.
        await tx.application.deleteMany({ where: { id: job.applicationId } });
        await recordAuditEvent(tx, {
          action: "application.deleted",
          projectId: job.projectId,
          applicationId: job.applicationId,
          metadata: { slug: app?.slug ?? null },
        });
      }),

    finishProjectDeletion: (job) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, { status: "DONE", lockedUntil: null });
        const project = await tx.project.findUnique({ where: { id: job.projectId } });
        await tx.project.deleteMany({ where: { id: job.projectId } });
        await recordAuditEvent(tx, {
          action: "project.deleted",
          projectId: job.projectId,
          metadata: { slug: project?.slug ?? null },
        });
      }),

    markFailed: (job, failure) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, {
          status: "FAILED",
          lockedUntil: null,
          lastErrorCode: failure.code,
        });
        await recordAuditEvent(tx, {
          action:
            job.kind === "DELETE_APPLICATION"
              ? "application.deletion_failed"
              : "project.deletion_failed",
          projectId: job.projectId,
          applicationId: job.applicationId,
          metadata: { errorCode: failure.code },
        });
      }),
  };
}
