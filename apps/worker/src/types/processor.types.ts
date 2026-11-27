import type { Logger } from "pino";
import type { DeploymentRepository } from "../repositories/deployment.repository.js";
import type { JobRepository } from "../repositories/job.repository.js";
import type { ClaimedJob } from "./job.types.js";
import type { KubernetesGateway } from "./kubernetes.types.js";

export type ProcessOutcome =
  "ready" | "failed" | "retry-scheduled" | "skipped" | "released" | "lease-lost";

export interface DeploymentProcessor {
  /** Runs one attempt of a claimed job. Throws only if a final DB write fails. */
  process(job: ClaimedJob, signal: AbortSignal): Promise<ProcessOutcome>;
}

export interface DeploymentProcessorDeps {
  jobs: JobRepository;
  deployments: DeploymentRepository;
  gateway: KubernetesGateway;
  logger: Logger;
  leaseMs: number;
  rolloutTimeoutMs: number;
  rolloutPollIntervalMs: number;
  ingressClassName?: string;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface WorkerLoopDeps {
  jobs: JobRepository;
  processor: DeploymentProcessor;
  logger: Logger;
  workerId: string;
  leaseMs: number;
  pollIntervalMs: number;
  errorBackoffMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}
