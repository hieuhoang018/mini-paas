import type { DeploymentStatus } from "@minipaas/db";
import { buildAppResources } from "@minipaas/kubernetes";
import type { Logger } from "pino";
import { ShutdownError } from "../errors/shutdown.error.js";
import { toWorkloadSpec } from "../mappers/workload-spec.mapper.js";
import type { DeploymentContext } from "../types/deployment.types.js";
import type { DeployJob } from "../types/job.types.js";
import type {
  DeploymentProcessorDeps,
  DeployProcessor,
  ProcessOutcome,
} from "../types/processor.types.js";
import type { RolloutVerdict, RolloutStall } from "../types/rollout.types.js";
import { sleep as defaultSleep } from "../utils/sleep.js";
import { resolveEnv } from "./env-resolver.service.js";
import { classifyError } from "./error-classifier.service.js";
import { attemptsExhausted, gaveUpFailure, runJobAttempt } from "./job-attempt.service.js";
import { evaluateRollout, rolloutTimeoutFailure } from "./rollout.service.js";

const TERMINAL_STATUSES = new Set<DeploymentStatus>(["READY", "FAILED", "CANCELLED"]);

/**
 * One attempt of a deployment job: render, apply, wait for the rollout, record the result.
 * Safe to run more than once for the same job: apply is idempotent, finished deployments
 * are skipped, and every write is fenced on the job lease.
 */
export function createDeploymentProcessor(deps: DeploymentProcessorDeps): DeployProcessor {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;

  async function attempt(
    job: DeployJob,
    signal: AbortSignal,
    log: Logger,
  ): Promise<ProcessOutcome> {
    const ctx = await deps.deployments.loadContext(job.deploymentId);
    if (!ctx || TERMINAL_STATUSES.has(ctx.status)) {
      await deps.jobs.complete(job);
      log.info({ status: ctx?.status }, "deployment already finished; skipping");
      return "skipped";
    }

    // Checked after the skip, so a finished deployment is never overwritten as failed.
    if (attemptsExhausted(job)) {
      await deps.deployments.markFailed(job, gaveUpFailure(job));
      log.warn("no attempts left; marked failed");
      return "failed";
    }

    const options = {
      ...(deps.ingressClassName ? { ingressClassName: deps.ingressClassName } : {}),
      ...(deps.projectQuota ? { quota: deps.projectQuota } : {}),
    };
    const env = resolveEnv(ctx.applicationId, ctx.envVars, deps.envKeyring ?? null);
    const resources = buildAppResources(toWorkloadSpec(ctx, env), options);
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
    job: DeployJob,
    ctx: DeploymentContext,
    name: string,
    signal: AbortSignal,
    log: Logger,
  ): Promise<RolloutVerdict> {
    const deadline = now() + deps.rolloutTimeoutMs;
    let lastHint: string | undefined;
    let lastStall: RolloutStall | undefined;

    for (;;) {
      if (signal.aborted) throw new ShutdownError();
      const observation = await deps.gateway.observeRollout(ctx.namespace, name, ctx.applicationId);
      const verdict = evaluateRollout(observation, ctx.deploymentId);
      if (verdict.state !== "progressing") return verdict;

      lastStall = verdict.stall;
      if (verdict.hint !== lastHint) {
        lastHint = verdict.hint;
        if (lastHint) log.info({ hint: lastHint }, "rollout progressing");
      }
      if (now() >= deadline) {
        return { state: "failed", failure: rolloutTimeoutFailure(lastStall) };
      }

      await deps.jobs.renewLease(job, deps.leaseMs);
      await sleep(deps.rolloutPollIntervalMs, signal);
    }
  }

  return {
    process(job, signal) {
      const log = deps.logger.child({
        jobId: job.id,
        kind: job.kind,
        deploymentId: job.deploymentId,
        attempt: job.attemptCount,
      });
      return runJobAttempt(deps, {
        job,
        log,
        attempt: () => attempt(job, signal, log),
        recordFailure: (failure) => deps.deployments.markFailed(job, failure),
        classify: classifyError,
      });
    },
  };
}
