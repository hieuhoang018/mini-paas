import type { ProjectQuota } from "@minipaas/kubernetes";
import type { Keyring } from "@minipaas/secrets";
import type { Logger } from "pino";
import type { ImageDigestResolver } from "@minipaas/github";
import type { BuildRepository } from "../repositories/build.repository.js";
import type { DeletionRepository } from "../repositories/deletion.repository.js";
import type { DeploymentRepository } from "../repositories/deployment.repository.js";
import type { JobRepository } from "../repositories/job.repository.js";
import type { ClaimedJob, DeleteJob, DeployBuildJob, DeployJob } from "./job.types.js";
import type { KubernetesGateway } from "./kubernetes.types.js";

export type ProcessOutcome =
  | "ready"
  | "deleted"
  | "deploy-queued"
  | "postponed"
  | "failed"
  | "retry-scheduled"
  | "skipped"
  | "released"
  | "lease-lost";

/** Runs one attempt of a claimed job. Throws only if a final DB write fails. */
export interface Processor<J extends ClaimedJob = ClaimedJob> {
  process(job: J, signal: AbortSignal): Promise<ProcessOutcome>;
}

export type JobProcessor = Processor<ClaimedJob>;
export type DeployProcessor = Processor<DeployJob>;
export type DeletionProcessor = Processor<DeleteJob>;
export type BuildDeployProcessor = Processor<DeployBuildJob>;

/** Shared by every processor: retries, lease, clock. */
export interface AttemptDeps {
  jobs: JobRepository;
  logger: Logger;
  now?: () => number;
}

export interface DeploymentProcessorDeps extends AttemptDeps {
  deployments: DeploymentRepository;
  gateway: KubernetesGateway;
  leaseMs: number;
  rolloutTimeoutMs: number;
  rolloutPollIntervalMs: number;
  ingressClassName?: string;
  /** Decrypts secret variables. Null when ENV_ENCRYPTION_KEYS isn't set. */
  envKeyring?: Keyring | null;
  /** Project namespace quota (PROJECT_QUOTA_*); the package default when unset. */
  projectQuota?: ProjectQuota;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface DeletionProcessorDeps extends AttemptDeps {
  deletions: DeletionRepository;
  gateway: KubernetesGateway;
}

export interface BuildDeployProcessorDeps extends AttemptDeps {
  builds: BuildRepository;
  registry: ImageDigestResolver;
  /** Wait before checking again while another deployment of the app is in progress. */
  busyRetryMs: number;
}

export interface WorkerLoopDeps {
  jobs: JobRepository;
  processor: JobProcessor;
  logger: Logger;
  workerId: string;
  leaseMs: number;
  pollIntervalMs: number;
  errorBackoffMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}
