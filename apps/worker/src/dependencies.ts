import type { PrismaClient } from "@minipaas/db";
import type { Logger } from "pino";
import { ROLLOUT_POLL_INTERVAL_MS } from "./constants/defaults.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createJobRepository } from "./repositories/job.repository.js";
import { createDeploymentProcessor } from "./services/deployment-processor.service.js";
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
  const processor = createDeploymentProcessor({
    jobs,
    deployments: createDeploymentRepository(prisma),
    gateway,
    logger,
    leaseMs: config.leaseMs,
    rolloutTimeoutMs: config.rolloutTimeoutMs,
    rolloutPollIntervalMs: ROLLOUT_POLL_INTERVAL_MS,
  });
  return createWorkerLoop({
    jobs,
    processor,
    logger,
    workerId: config.workerId,
    leaseMs: config.leaseMs,
    pollIntervalMs: config.pollIntervalMs,
  });
}
