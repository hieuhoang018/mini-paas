import { DeploymentErrorCode } from "@minipaas/db";
import type { Logger } from "pino";
import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import { LeaseLostError } from "../errors/lease-lost.error.js";
import { ShutdownError } from "../errors/shutdown.error.js";
import type { JobErrorCode, JobFailure } from "../types/failure.types.js";
import type { ClaimedJob } from "../types/job.types.js";
import type { AttemptDeps, ProcessOutcome } from "../types/processor.types.js";
import { retryDelayMs } from "../utils/backoff.js";

type FailureRecord<C extends JobErrorCode> = Pick<JobFailure<C>, "code" | "safeMessage">;

interface JobAttempt<J extends ClaimedJob, C extends JobErrorCode> {
  job: J;
  log: Logger;
  attempt: () => Promise<ProcessOutcome>;
  recordFailure: (failure: FailureRecord<C>) => Promise<void>;
  /** Maps a thrown error to a code and a retry decision. */
  classify: (err: unknown) => JobFailure<C>;
}

/**
 * Runs one attempt of any job kind and handles what every kind shares:
 * - lease lost: stop, write nothing (another worker owns the job now);
 * - shutdown: hand the job back without using up the attempt;
 * - errors: classify, then retry with backoff or record a permanent failure.
 */
export async function runJobAttempt<J extends ClaimedJob, C extends JobErrorCode>(
  deps: AttemptDeps,
  { job, log, attempt, recordFailure, classify }: JobAttempt<J, C>,
): Promise<ProcessOutcome> {
  const now = deps.now ?? Date.now;
  try {
    return await attempt();
  } catch (err) {
    if (err instanceof LeaseLostError) {
      log.warn("lease lost; another worker owns this job now");
      return "lease-lost";
    }
    if (err instanceof ShutdownError) {
      await deps.jobs.release(job);
      log.info("released job for shutdown");
      return "released";
    }

    const failure = classify(err);
    if (failure.retryable && job.attemptCount < job.maxAttempts) {
      const delayMs = retryDelayMs(job.attemptCount);
      await deps.jobs.scheduleRetry(job, new Date(now() + delayMs), failure.code);
      log.warn({ err, code: failure.code, delayMs }, "attempt failed; retry scheduled");
      return "retry-scheduled";
    }

    await recordFailure(failure);
    log.error({ err, code: failure.code }, "job failed");
    return "failed";
  }
}

/** True when a reclaimed job (e.g. after a crash on its last attempt) has no attempts left. */
export const attemptsExhausted = (job: ClaimedJob): boolean => job.attemptCount > job.maxAttempts;

const DEPLOYMENT_ERROR_CODES = new Set<string>(Object.values(DeploymentErrorCode));

export const gaveUpFailure = (job: ClaimedJob): FailureRecord<DeploymentErrorCode> => ({
  code:
    job.lastErrorCode && DEPLOYMENT_ERROR_CODES.has(job.lastErrorCode)
      ? (job.lastErrorCode as DeploymentErrorCode)
      : "INTERNAL_ERROR",
  safeMessage: FAILURE_MESSAGES.gaveUp(job.maxAttempts),
});
