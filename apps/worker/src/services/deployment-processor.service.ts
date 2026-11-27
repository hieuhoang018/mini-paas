import type { DeploymentStatus } from "@minipaas/db";
import { buildAppResources } from "@minipaas/kubernetes";
import type { Logger } from "pino";
import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import { LeaseLostError } from "../errors/lease-lost.error.js";
import { ShutdownError } from "../errors/shutdown.error.js";
import { toWorkloadSpec } from "../mappers/workload-spec.mapper.js";
import type { DeploymentContext } from "../types/deployment.types.js";
import type { ClaimedJob } from "../types/job.types.js";
import type {
  DeploymentProcessor,
  DeploymentProcessorDeps,
  ProcessOutcome,
} from "../types/processor.types.js";
import type { RolloutVerdict } from "../types/rollout.types.js";
import { retryDelayMs } from "../utils/backoff.js";
import { sleep as defaultSleep } from "../utils/sleep.js";
import { classifyError } from "./error-classifier.service.js";
import { evaluateRollout, rolloutTimeoutFailure } from "./rollout.service.js";

const TERMINAL_STATUSES = new Set<DeploymentStatus>(["READY", "FAILED", "CANCELLED"]);

/**
 * One attempt of a deployment job: render, apply, wait for the rollout, record the result.
 * Safe to run more than once for the same job: apply is idempotent, finished deployments
 * are skipped, and every write is fenced on the job lease.
 */
export function createDeploymentProcessor(deps: DeploymentProcessorDeps): DeploymentProcessor {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;

  async function attempt(
    job: ClaimedJob,
    signal: AbortSignal,
    log: Logger,
  ): Promise<ProcessOutcome> {
    const ctx = await deps.deployments.loadContext(job.deploymentId);
    if (!ctx || TERMINAL_STATUSES.has(ctx.status)) {
      await deps.jobs.complete(job);
      log.info({ status: ctx?.status }, "deployment already finished; skipping");
      return "skipped";
    }

    // A lease that expired on the last allowed attempt (e.g. the worker crashed) lands here.
    if (job.attemptCount > job.maxAttempts) {
      await deps.deployments.markFailed(job, {
        code: job.lastErrorCode ?? "INTERNAL_ERROR",
        safeMessage: FAILURE_MESSAGES.gaveUp(job.maxAttempts),
      });
      log.warn("no attempts left; marked failed");
      return "failed";
    }

    const options = deps.ingressClassName ? { ingressClassName: deps.ingressClassName } : {};
    const resources = buildAppResources(toWorkloadSpec(ctx), options);
    await deps.deployments.markApplying(job);
    await deps.gateway.apply(resources);
    log.info("applied resources; waiting for rollout");

    const name = resources.deployment.metadata?.name ?? "";
    const verdict = await waitForRollout(job, ctx, name, signal, log);
    if (verdict.state === "ready") {
      await deps.deployments.markReady(job);
      log.info("deployment ready");
      return "ready";
    }
    if (verdict.state === "failed") {
      await deps.deployments.markFailed(job, verdict.failure);
      log.warn({ code: verdict.failure.code }, "deployment failed");
      return "failed";
    }
    throw new Error("unreachable: rollout still progressing");
  }

  async function waitForRollout(
    job: ClaimedJob,
    ctx: DeploymentContext,
    name: string,
    signal: AbortSignal,
    log: Logger,
  ): Promise<RolloutVerdict> {
    const deadline = now() + deps.rolloutTimeoutMs;
    let lastHint: string | undefined;

    for (;;) {
      if (signal.aborted) throw new ShutdownError();
      const observation = await deps.gateway.observeRollout(ctx.namespace, name, ctx.applicationId);
      const verdict = evaluateRollout(observation, ctx.deploymentId);
      if (verdict.state !== "progressing") return verdict;

      if (verdict.hint !== lastHint) {
        lastHint = verdict.hint;
        if (lastHint) log.info({ hint: lastHint }, "rollout progressing");
      }
      if (now() >= deadline) {
        return { state: "failed", failure: rolloutTimeoutFailure(lastHint !== undefined) };
      }

      await deps.jobs.renewLease(job, deps.leaseMs);
      await sleep(deps.rolloutPollIntervalMs, signal);
    }
  }

  return {
    async process(job, signal) {
      const log = deps.logger.child({
        jobId: job.id,
        deploymentId: job.deploymentId,
        attempt: job.attemptCount,
      });

      try {
        return await attempt(job, signal, log);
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

        await deps.deployments.markFailed(job, failure);
        log.error({ err, code: failure.code }, "deployment failed");
        return "failed";
      }
    },
  };
}
