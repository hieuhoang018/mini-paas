import type { ProjectQuota } from "@minipaas/kubernetes";

/** How much each user may create and each project may reserve (ADR 0004). Same for admins. */
export interface PlatformLimits {
  /** Projects one user may own (MAX_PROJECTS_PER_USER). Projects being deleted don't count. */
  projectsPerUser: number;
  /** Apps one project may hold (MAX_APPS_PER_PROJECT). Apps being deleted don't count. */
  appsPerProject: number;
  /** CPU, memory, and pods all of a project's apps may reserve (PROJECT_QUOTA_*). */
  projectQuota: ProjectQuota;
}
