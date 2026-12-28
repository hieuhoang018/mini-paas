import type { AdminOverviewDto } from "@minipaas/contracts";
import {
  OVERVIEW_DAYS,
  OVERVIEW_RECENT_LIMIT,
  WORKER_LISTED_MS,
  WORKER_ONLINE_MS,
} from "../constants/overview.js";
import type { OverviewRepository } from "../repositories/overview.repository.js";
import type { CurrentUser } from "../types/user.types.js";
import { assertAdmin } from "../utils/access.js";
import { fillDays, windowStart } from "../utils/fill-days.js";

export interface AdminOverviewService {
  overview(user: CurrentUser): Promise<AdminOverviewDto>;
}

export function createAdminOverviewService(deps: {
  overview: OverviewRepository;
  now?: () => Date;
}): AdminOverviewService {
  const now = deps.now ?? (() => new Date());
  return {
    async overview(user) {
      assertAdmin(user);
      const at = now();
      const data = await deps.overview.load({
        since: windowStart(at, OVERVIEW_DAYS),
        workersSince: new Date(at.getTime() - WORKER_LISTED_MS),
        recentLimit: OVERVIEW_RECENT_LIMIT,
      });
      const apps = data.appsByStatus;
      const { ready, failed } = data.finished;
      return {
        generatedAt: at.toISOString(),
        projects: data.projects,
        apps: {
          total: Object.values(apps).reduce((sum, n) => sum + n, 0),
          running: apps.RUNNING ?? 0,
          failed: apps.FAILED ?? 0,
          deploying: apps.DEPLOYING ?? 0,
        },
        deployments: {
          days: OVERVIEW_DAYS,
          ready,
          failed,
          successRate: ready + failed === 0 ? null : ready / (ready + failed),
          medianDurationMs: data.medianDurationMs,
          daily: fillDays(data.days, at, OVERVIEW_DAYS),
        },
        jobs: {
          pending: data.jobs.pending,
          running: data.jobs.running,
          oldestPendingAt: data.jobs.oldestPendingAt?.toISOString() ?? null,
        },
        workers: data.workers.map((w) => ({
          id: w.workerId,
          startedAt: w.startedAt.toISOString(),
          lastSeenAt: w.lastSeenAt.toISOString(),
          online: at.getTime() - w.lastSeenAt.getTime() <= WORKER_ONLINE_MS,
          clusterOk: w.clusterOk,
        })),
        recentJobs: data.recentJobs.map((j) => ({ ...j, updatedAt: j.updatedAt.toISOString() })),
        recentFailures: data.recentFailures.map((f) => ({
          ...f,
          finishedAt: f.finishedAt.toISOString(),
        })),
      };
    },
  };
}
