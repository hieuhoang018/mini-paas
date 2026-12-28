import { DEFAULT_PROJECT_QUOTA } from "@minipaas/kubernetes";
import type { PlatformLimits } from "../types/limits.types.js";

/** Owner decision 2026-12-25 (ADR 0004): the numbers in the project-settings design. */
export const DEFAULT_PLATFORM_LIMITS: Readonly<PlatformLimits> = {
  projectsPerUser: 5,
  appsPerProject: 10,
  projectQuota: DEFAULT_PROJECT_QUOTA,
};
