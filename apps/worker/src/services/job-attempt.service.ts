import type { Logger } from "pino";
import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import { LeaseLostError } from "../errors/lease-lost.error.js";
import { ShutdownError } from "../errors/shutdown.error.js";
import type { DeploymentFailure } from "../types/failure.types.js";
import type { ClaimedJob } from "../types/job.types.js";
import type { AttemptDeps, ProcessOutcome } from "../types/processor.types.js";
import { retryDelayMs } from "../utils/backoff.js";
import { classifyError } from "./error-classifier.service.js";

type FailureRecord = Pick<DeploymentFailure, "code" | "safeMessage">;

/**
 * Runs one attempt of any job kind and handles what every kind shares:
 * - lease lost: stop, write nothing (another worker owns the job now);
 * - shutdown: hand the job back without using up the attempt;
 * - errors: classify, then retry with backoff or record a permanent failure.
 */
export async function runJobAttempt<J extends ClaimedJob>(
  deps: AttemptDeps,
  job: J,
  log: Logger,
  attempt: () => Promise<ProcessOutcome>,
  recordFailure: (failure: FailureRecord) => Promise<void>,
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

    const failure = classifyError(err);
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

export const gaveUpFailure = (job: ClaimedJob): FailureRecord => ({
  code: job.lastErrorCode ?? "INTERNAL_ERROR",
  safeMessage: FAILURE_MESSAGES.gaveUp(job.maxAttempts),
});
