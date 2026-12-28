import type { ProjectQuota } from "@minipaas/kubernetes";
import type { Keyring } from "@minipaas/secrets";

export interface WorkerConfig {
  databaseUrl: string;
  /** kubectl context the worker acts on. Never inferred from the current context. */
  kubeContext: string;
  logLevel: string;
  /** Unique per process; written to `locked_by` so lease checks can tell workers apart. */
  workerId: string;
  /** How long to wait before polling again when no job is ready. */
  pollIntervalMs: number;
  /** How long a claimed job stays locked without a heartbeat before others may reclaim it. */
  leaseMs: number;
  /** Per-attempt cap on waiting for a rollout to become ready. */
  rolloutTimeoutMs: number;
  /** Registry GitHub builds push to (REGISTRY_URL, default https://ghcr.io); read anonymously. */
  registryUrl: string;
  /** Decrypts secret variables (ENV_ENCRYPTION_KEYS). Null: apps with secrets fail to deploy. */
  envKeyring: Keyring | null;
  /** Per-project namespace quota (PROJECT_QUOTA_*); also used to check GitHub build deploys. */
  projectQuota: ProjectQuota;
  /** Where /health/live and /health/ready listen (WORKER_HEALTH_HOST, WORKER_HEALTH_PORT). */
  healthHost: string;
  healthPort: number;
}
