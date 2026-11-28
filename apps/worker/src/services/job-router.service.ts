import type { Logger } from "pino";
import type { JobRepository } from "../repositories/job.repository.js";
import type { DeletionProcessor, DeployProcessor, JobProcessor } from "../types/processor.types.js";
import { isDeleteJob, isDeployJob } from "../utils/job-guards.js";

interface JobRouterDeps {
  deploy: DeployProcessor;
  deletion: DeletionProcessor;
  jobs: JobRepository;
  logger: Logger;
}

/** Sends each claimed job to the processor for its kind. */
export function createJobRouter({ deploy, deletion, jobs, logger }: JobRouterDeps): JobProcessor {
  return {
    async process(job, signal) {
      if (isDeployJob(job)) return deploy.process(job, signal);
      if (isDeleteJob(job)) return deletion.process(job, signal);

      // Can't happen while the DB CHECK constraint holds; don't leave the job stuck.
      logger.error({ jobId: job.id, kind: job.kind }, "job is missing its target; failing it");
      await jobs.fail(job, "INTERNAL_ERROR");
      return "failed";
    },
  };
}
