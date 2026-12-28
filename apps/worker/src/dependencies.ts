import type { PrismaClient } from "@minipaas/db";
import { createImageDigestResolver } from "@minipaas/github";
import type { Logger } from "pino";
import { BUILD_BUSY_RETRY_MS, ROLLOUT_POLL_INTERVAL_MS } from "./constants/defaults.js";
import { createBuildRepository } from "./repositories/build.repository.js";
import { createDeletionRepository } from "./repositories/deletion.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createHeartbeatRepository } from "./repositories/heartbeat.repository.js";
import { createJobRepository } from "./repositories/job.repository.js";
import { createBuildDeployProcessor } from "./services/build-deploy-processor.service.js";
import { createDeletionProcessor } from "./services/deletion-processor.service.js";
import { createDeploymentProcessor } from "./services/deployment-processor.service.js";
import { createHeartbeat } from "./services/heartbeat.service.js";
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
    envKeyring: config.envKeyring,
    projectQuota: config.projectQuota,
  });
  const build = createBuildDeployProcessor({
    jobs,
    builds: createBuildRepository(prisma, config.projectQuota),
    registry: createImageDigestResolver({ registryUrl: config.registryUrl }),
    logger,
    busyRetryMs: BUILD_BUSY_RETRY_MS,
  });
  const deletion = createDeletionProcessor({
    jobs,
    deletions: createDeletionRepository(prisma),
    gateway,
    logger,
  });
  const processor = createJobRouter({ deploy, build, deletion, jobs, logger });
  return createWorkerLoop({
    jobs,
    processor,
    logger,
    workerId: config.workerId,
    leaseMs: config.leaseMs,
    pollIntervalMs: config.pollIntervalMs,
  });
}

/** The heartbeat beside the loop: cluster check, heartbeat row, and /health/ready's state. */
export function createWorkerHeartbeat(
  prisma: PrismaClient,
  gateway: KubernetesGateway,
  config: WorkerConfig,
  logger: Logger,
) {
  return createHeartbeat({
    heartbeats: createHeartbeatRepository(prisma),
    gateway,
    workerId: config.workerId,
    logger,
  });
}
