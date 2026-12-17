import type { Logger } from "pino";
import type { DeleteJob } from "../types/job.types.js";
import type {
  DeletionProcessor,
  DeletionProcessorDeps,
  ProcessOutcome,
} from "../types/processor.types.js";
import { classifyError } from "./error-classifier.service.js";
import { attemptsExhausted, gaveUpFailure, runJobAttempt } from "./job-attempt.service.js";

/**
 * One attempt of a delete job: remove the target's cluster objects (only ones MiniPaaS owns),
 * then its DB row. Safe to repeat: missing objects and rows are treated as already deleted.
 */
export function createDeletionProcessor(deps: DeletionProcessorDeps): DeletionProcessor {
  async function attempt(job: DeleteJob, log: Logger): Promise<ProcessOutcome> {
    if (attemptsExhausted(job)) {
      await deps.deletions.markFailed(job, gaveUpFailure(job));
      log.warn("no attempts left; marked failed");
      return "failed";
    }

    if (job.kind === "DELETE_APPLICATION") {
      await deps.gateway.deleteAppResources(job.namespace, job.projectId, job.applicationId);
      await deps.deletions.finishApplicationDeletion(job);
    } else {
      // The namespace goes with everything left in it. Namespace termination finishes in the
      // background; its name is never reused (it is derived from the project's UUID).
      await deps.gateway.deleteProjectNamespace(job.namespace, job.projectId);
      await deps.deletions.finishProjectDeletion(job);
    }
    log.info("deleted");
    return "deleted";
  }

  return {
    process(job) {
      const log = deps.logger.child({
        jobId: job.id,
        kind: job.kind,
        projectId: job.projectId,
        applicationId: job.applicationId,
        attempt: job.attemptCount,
      });
      return runJobAttempt(deps, {
        job,
        log,
        attempt: () => attempt(job, log),
        recordFailure: (failure) => deps.deletions.markFailed(job, failure),
        classify: classifyError,
      });
    },
  };
}
