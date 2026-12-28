import type { ProjectQuota } from "../types/quota.types.js";

/**
 * Per-project namespace quota when none is configured (owner decision 2026-12-25, ADR 0004).
 * Memory is twice the per-app maximum, so even the largest app can roll out with its surge pod.
 */
export const DEFAULT_PROJECT_QUOTA: Readonly<ProjectQuota> = {
  cpuMillicores: 4000,
  memoryMiB: 8192,
  pods: 20,
};

/** Resources a container gets when it doesn't set any (LimitRange default; MiniPaaS always sets them). */
export const DEFAULT_CONTAINER_RESOURCES = { cpuMillicores: 100, memoryMiB: 128 } as const;

/** Names of the per-project ResourceQuota and LimitRange. */
export const RESOURCE_QUOTA_NAME = "minipaas-quota";
export const LIMIT_RANGE_NAME = "minipaas-limits";
