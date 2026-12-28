import { DEFAULT_PLATFORM_LIMITS } from "../constants/limits.js";
import type { PlatformLimits } from "../types/limits.types.js";
import { parsePositiveInt } from "../utils/parse-positive-int.js";

/** MAX_* and PROJECT_QUOTA_* (the worker reads the same PROJECT_QUOTA_* variables). */
export function loadLimits(env: NodeJS.ProcessEnv): PlatformLimits {
  const d = DEFAULT_PLATFORM_LIMITS;
  return {
    projectsPerUser: parsePositiveInt(
      env.MAX_PROJECTS_PER_USER,
      d.projectsPerUser,
      "MAX_PROJECTS_PER_USER",
    ),
    appsPerProject: parsePositiveInt(
      env.MAX_APPS_PER_PROJECT,
      d.appsPerProject,
      "MAX_APPS_PER_PROJECT",
    ),
    projectQuota: {
      cpuMillicores: parsePositiveInt(
        env.PROJECT_QUOTA_CPU_MILLICORES,
        d.projectQuota.cpuMillicores,
        "PROJECT_QUOTA_CPU_MILLICORES",
      ),
      memoryMiB: parsePositiveInt(
        env.PROJECT_QUOTA_MEMORY_MIB,
        d.projectQuota.memoryMiB,
        "PROJECT_QUOTA_MEMORY_MIB",
      ),
      pods: parsePositiveInt(env.PROJECT_QUOTA_PODS, d.projectQuota.pods, "PROJECT_QUOTA_PODS"),
    },
  };
}
