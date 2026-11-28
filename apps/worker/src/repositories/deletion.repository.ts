import type { PrismaClient } from "@minipaas/db";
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
        // deleteMany: a no-op if an earlier attempt already removed the row.
        await tx.application.deleteMany({ where: { id: job.applicationId } });
      }),

    finishProjectDeletion: (job) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, { status: "DONE", lockedUntil: null });
        await tx.project.deleteMany({ where: { id: job.projectId } });
      }),

    markFailed: (job, failure) =>
      updateFencedJob(prisma, job, {
        status: "FAILED",
        lockedUntil: null,
        lastErrorCode: failure.code,
      }),
  };
}
