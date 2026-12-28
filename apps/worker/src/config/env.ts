import { parseRegistryUrl } from "@minipaas/github";
import { parseKeyring } from "@minipaas/secrets";
import {
  DEFAULT_HEALTH_HOST,
  DEFAULT_HEALTH_PORT,
  DEFAULT_KUBE_CONTEXT,
  DEFAULT_LEASE_MS,
  DEFAULT_POLL_INTERVAL_MS,
  DEFAULT_ROLLOUT_TIMEOUT_MS,
  ROLLOUT_POLL_INTERVAL_MS,
} from "../constants/defaults.js";
import type { WorkerConfig } from "../types/config.types.js";
import { parsePositiveInt } from "../utils/parse-positive-int.js";
import { parsePort } from "../utils/parse-port.js";
import { parseProjectQuota } from "../utils/project-quota.js";
import { generateWorkerId } from "../utils/worker-id.js";

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  newWorkerId: () => string = generateWorkerId,
): WorkerConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (copy .env.example to .env)");
  }

  const leaseMs = parsePositiveInt(env.WORKER_LEASE_MS, DEFAULT_LEASE_MS, "WORKER_LEASE_MS");
  // The lease is renewed on every rollout poll; it must survive a few missed polls.
  if (leaseMs < ROLLOUT_POLL_INTERVAL_MS * 3) {
    throw new Error(`WORKER_LEASE_MS must be at least ${ROLLOUT_POLL_INTERVAL_MS * 3}`);
  }

  return {
    databaseUrl,
    kubeContext: env.KUBE_CONTEXT || DEFAULT_KUBE_CONTEXT,
    logLevel: env.LOG_LEVEL ?? "info",
    workerId: env.WORKER_ID || newWorkerId(),
    pollIntervalMs: parsePositiveInt(
      env.WORKER_POLL_INTERVAL_MS,
      DEFAULT_POLL_INTERVAL_MS,
      "WORKER_POLL_INTERVAL_MS",
    ),
    leaseMs,
    rolloutTimeoutMs: parsePositiveInt(
      env.WORKER_ROLLOUT_TIMEOUT_MS,
      DEFAULT_ROLLOUT_TIMEOUT_MS,
      "WORKER_ROLLOUT_TIMEOUT_MS",
    ),
    registryUrl: parseRegistryUrl(env.REGISTRY_URL),
    envKeyring: env.ENV_ENCRYPTION_KEYS?.trim() ? parseKeyring(env.ENV_ENCRYPTION_KEYS) : null,
    projectQuota: parseProjectQuota(env),
    healthHost: env.WORKER_HEALTH_HOST || DEFAULT_HEALTH_HOST,
    healthPort: parsePort(env.WORKER_HEALTH_PORT, DEFAULT_HEALTH_PORT, "WORKER_HEALTH_PORT"),
  };
}
