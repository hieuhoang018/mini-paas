import type { PrismaClient } from "@minipaas/db";
import type { Logger } from "pino";
import { ROLLOUT_POLL_INTERVAL_MS } from "./constants/defaults.js";
import { createDeletionRepository } from "./repositories/deletion.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createJobRepository } from "./repositories/job.repository.js";
import { createDeletionProcessor } from "./services/deletion-processor.service.js";
import { createDeploymentProcessor } from "./services/deployment-processor.service.js";
import { createJobRouter } from "./services/job-router.service.js";
import { createWorkerLoop } from "./services/worker-loop.service.js";
import type { WorkerConfig } from "./types/config.types.js";
import type { KubernetesGateway } from "./types/kubernetes.types.js";

/** Composition root: wires repositories, the gateway, and services into the worker loop. */
export function createWorker(
  prisma: PrismaClient,
  gateway: KubernetesGateway,
  config: WorkerConfig,
  logger: Logger,
) {
  const jobs = createJobRepository(prisma);
  const deploy = createDeploymentProcessor({
    jobs,
    deployments: createDeploymentRepository(prisma),
    gateway,
    logger,
    leaseMs: config.leaseMs,
    rolloutTimeoutMs: config.rolloutTimeoutMs,
    rolloutPollIntervalMs: ROLLOUT_POLL_INTERVAL_MS,
  });
  const deletion = createDeletionProcessor({
    jobs,
    deletions: createDeletionRepository(prisma),
    gateway,
    logger,
  });
  const processor = createJobRouter({ deploy, deletion, jobs, logger });
  return createWorkerLoop({
    jobs,
    processor,
    logger,
    workerId: config.workerId,
    leaseMs: config.leaseMs,
    pollIntervalMs: config.pollIntervalMs,
  });
}
