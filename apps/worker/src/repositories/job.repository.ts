import { DeploymentErrorCode, type PrismaClient } from "@minipaas/db";
import type { ClaimedJob } from "../types/job.types.js";
import { updateFencedJob } from "./job-fence.js";

export interface JobRepository {
  /**
   * Atomically claims the next job of any kind that is due (PENDING and past nextAttemptAt) or whose
   * lease expired (CLAIMED by a worker that stopped renewing). Increments attemptCount.
   * Concurrent workers never get the same job (FOR UPDATE SKIP LOCKED).
   */
  claimNext(workerId: string, leaseMs: number): Promise<ClaimedJob | null>;
  /** Extends the lease. Throws LeaseLostError if another worker took the job. */
  renewLease(job: ClaimedJob, leaseMs: number): Promise<void>;
  /** Marks the job DONE without touching the deployment (duplicate delivery). */
  complete(job: ClaimedJob): Promise<void>;
  /** Unlocks the job so it can be claimed again at `nextAttemptAt`. */
  scheduleRetry(
    job: ClaimedJob,
    nextAttemptAt: Date,
    errorCode: DeploymentErrorCode,
  ): Promise<void>;
  /** Unlocks the job immediately without using up the attempt (worker shutdown). */
  release(job: ClaimedJob): Promise<void>;
  /** Marks the job FAILED without touching anything else. */
  fail(job: ClaimedJob, errorCode: DeploymentErrorCode): Promise<void>;
}

interface ClaimedRow {
  id: string;
  kind: ClaimedJob["kind"];
  deploymentId: string | null;
  projectId: string | null;
  applicationId: string | null;
  namespace: string | null;
  attemptCount: number;
  maxAttempts: number;
  lastErrorCode: string | null;
}

const KNOWN_ERROR_CODES = new Set<string>(Object.values(DeploymentErrorCode));

export function createJobRepository(prisma: PrismaClient): JobRepository {
  const leaseUntil = (leaseMs: number) => new Date(Date.now() + leaseMs);

  return {
    async claimNext(workerId, leaseMs) {
      const rows = await prisma.$queryRaw<ClaimedRow[]>`
        UPDATE jobs
        SET status = 'CLAIMED',
            locked_by = ${workerId},
            locked_until = now() + ${leaseMs}::int * interval '1 millisecond',
            attempt_count = attempt_count + 1,
            updated_at = now()
        WHERE id = (
          SELECT id FROM jobs
          WHERE (status = 'PENDING' AND next_attempt_at <= now())
             OR (status = 'CLAIMED' AND locked_until < now())
          ORDER BY next_attempt_at, id
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING id,
                  kind::text AS kind,
                  deployment_id AS "deploymentId",
                  project_id AS "projectId",
                  application_id AS "applicationId",
                  namespace,
                  attempt_count AS "attemptCount",
                  max_attempts AS "maxAttempts",
                  last_error_code AS "lastErrorCode"`;

      const row = rows[0];
      if (!row) return null;
      const lastErrorCode =
        row.lastErrorCode && KNOWN_ERROR_CODES.has(row.lastErrorCode)
          ? (row.lastErrorCode as DeploymentErrorCode)
          : null;
      return { ...row, lastErrorCode, lockedBy: workerId };
    },

    renewLease: (job, leaseMs) =>
      updateFencedJob(prisma, job, { lockedUntil: leaseUntil(leaseMs) }),

    complete: (job) => updateFencedJob(prisma, job, { status: "DONE", lockedUntil: null }),

    scheduleRetry: (job, nextAttemptAt, errorCode) =>
      updateFencedJob(prisma, job, {
        status: "PENDING",
        lockedBy: null,
        lockedUntil: null,
        nextAttemptAt,
        lastErrorCode: errorCode,
      }),

    release: (job) =>
      updateFencedJob(prisma, job, {
        status: "PENDING",
        lockedBy: null,
        lockedUntil: null,
        nextAttemptAt: new Date(),
        attemptCount: { decrement: 1 },
      }),

    fail: (job, errorCode) =>
      updateFencedJob(prisma, job, {
        status: "FAILED",
        lockedUntil: null,
        lastErrorCode: errorCode,
      }),
  };
}
