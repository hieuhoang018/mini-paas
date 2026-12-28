import { DEFAULT_PROJECT_QUOTA, type ProjectQuota } from "@minipaas/kubernetes";
import { parsePositiveInt } from "./parse-positive-int.js";

/** PROJECT_QUOTA_* from the environment, same variables and defaults as the API. */
export function parseProjectQuota(env: NodeJS.ProcessEnv): ProjectQuota {
  return {
    cpuMillicores: parsePositiveInt(
      env.PROJECT_QUOTA_CPU_MILLICORES,
      DEFAULT_PROJECT_QUOTA.cpuMillicores,
      "PROJECT_QUOTA_CPU_MILLICORES",
    ),
    memoryMiB: parsePositiveInt(
      env.PROJECT_QUOTA_MEMORY_MIB,
      DEFAULT_PROJECT_QUOTA.memoryMiB,
      "PROJECT_QUOTA_MEMORY_MIB",
    ),
    pods: parsePositiveInt(
      env.PROJECT_QUOTA_PODS,
      DEFAULT_PROJECT_QUOTA.pods,
      "PROJECT_QUOTA_PODS",
    ),
  };
}
