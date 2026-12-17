import { imageAtDigest, repositoryOnRegistry, type DigestResult } from "@minipaas/github";
import type { Logger } from "pino";
import type { BuildDeployBlocker, BuildDeployErrorCode } from "../types/build.types.js";
import type { DeployBuildJob } from "../types/job.types.js";
import type {
  BuildDeployProcessor,
  BuildDeployProcessorDeps,
  ProcessOutcome,
} from "../types/processor.types.js";
import { buildDeployBlocker } from "../utils/build-deploy-blocker.js";
import { isBuildDeployErrorCode } from "../utils/build-error-code.js";
import { classifyBuildError } from "./build-error-classifier.service.js";
import { attemptsExhausted, runJobAttempt } from "./job-attempt.service.js";

const DIGEST_ERRORS: Record<Exclude<DigestResult["status"], "found">, BuildDeployErrorCode> = {
  not_found: "IMAGE_NOT_FOUND",
  denied: "IMAGE_NOT_PUBLIC",
  invalid: "INVALID_IMAGE",
};

/**
 * One attempt of a DEPLOY_BUILD job: resolve the commit's image tag to a digest, then queue a
 * normal deployment of `<repository>@<digest>`, which the DEPLOY path rolls out. Safe to run
 * more than once: handled builds are skipped and the queueing re-checks under a row lock.
 */
export function createBuildDeployProcessor(deps: BuildDeployProcessorDeps): BuildDeployProcessor {
  const now = deps.now ?? Date.now;
  const { registry } = deps;

  async function attempt(job: DeployBuildJob, log: Logger): Promise<ProcessOutcome> {
    const ctx = await deps.builds.loadContext(job.buildId);
    if (!ctx) return settle(job, { kind: "done" }, log);
    const blocker = buildDeployBlocker(ctx);
    if (blocker) return settle(job, blocker, log);

    if (attemptsExhausted(job)) {
      const code = isBuildDeployErrorCode(job.lastErrorCode) ? job.lastErrorCode : "INTERNAL_ERROR";
      return notDeployed(job, code, log);
    }

    // The tagless image repository the API stored when the app was created.
    const repository = repositoryOnRegistry(ctx.imageReference, registry.registryHost);
    if (!repository) return notDeployed(job, "INVALID_IMAGE", log);

    const resolved = await registry.resolve(repository, ctx.commitSha);
    if (resolved.status !== "found") return notDeployed(job, DIGEST_ERRORS[resolved.status], log);

    const image = imageAtDigest(registry.registryHost, repository, resolved.digest);
    const result = await deps.builds.queueDeployment(job, { image, digest: resolved.digest });
    if (result.status === "queued") {
      log.info({ deploymentId: result.deploymentId, image }, "deployment queued for build");
      return "deploy-queued";
    }
    if (result.status === "busy") {
      // Doesn't use up an attempt: deployments always finish, so this wait is bounded.
      await deps.jobs.release(job, new Date(now() + deps.busyRetryMs));
      log.info("another deployment of the app is in progress; waiting");
      return "postponed";
    }
    return settle(job, result.blocker, log);
  }

  async function settle(
    job: DeployBuildJob,
    blocker: BuildDeployBlocker,
    log: Logger,
  ): Promise<ProcessOutcome> {
    if (blocker.kind === "not_deployed") return notDeployed(job, blocker.code, log);
    await deps.jobs.complete(job);
    log.info({ reason: blocker.kind === "skip" ? blocker.reason : "handled" }, "build skipped");
    return "skipped";
  }

  async function notDeployed(
    job: DeployBuildJob,
    code: BuildDeployErrorCode,
    log: Logger,
  ): Promise<ProcessOutcome> {
    await deps.builds.markNotDeployed(job, code);
    if (code === "SUPERSEDED") {
      log.info("a newer build was already deployed; skipped");
      return "skipped";
    }
    log.warn({ code }, "build not deployed");
    return "failed";
  }

  return {
    process(job) {
      const log = deps.logger.child({
        jobId: job.id,
        kind: job.kind,
        buildId: job.buildId,
        attempt: job.attemptCount,
      });
      return runJobAttempt(deps, {
        job,
        log,
        attempt: () => attempt(job, log),
        recordFailure: (failure) => deps.builds.markNotDeployed(job, failure.code),
        classify: classifyBuildError,
      });
    },
  };
}
