import { LOOP_ERROR_BACKOFF_MS } from "../constants/defaults.js";
import type { WorkerLoopDeps } from "../types/processor.types.js";
import { sleep as defaultSleep } from "../utils/sleep.js";

/** Claims and processes one job at a time until `signal` aborts. */
export function createWorkerLoop(deps: WorkerLoopDeps) {
  const sleep = deps.sleep ?? defaultSleep;
  const errorBackoffMs = deps.errorBackoffMs ?? LOOP_ERROR_BACKOFF_MS;

  return {
    async run(signal: AbortSignal): Promise<void> {
      deps.logger.info("worker started");
      while (!signal.aborted) {
        try {
          const job = await deps.jobs.claimNext(deps.workerId, deps.leaseMs);
          if (!job) {
            await sleep(deps.pollIntervalMs, signal);
            continue;
          }
          const outcome = await deps.processor.process(job, signal);
          deps.logger.info({ jobId: job.id, deploymentId: job.deploymentId, outcome }, "job done");
        } catch (err) {
          // E.g. the DB is unreachable. A held job's lease expires and it is reclaimed later.
          deps.logger.error({ err }, "worker loop error");
          await sleep(errorBackoffMs, signal);
        }
      }
      deps.logger.info("worker stopped");
    },
  };
}
