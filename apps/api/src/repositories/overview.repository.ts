import type { PrismaClient } from "@minipaas/db";
import type { OverviewData } from "../types/overview.types.js";

export interface OverviewRepository {
  /** Everything the admin overview shows: finished deployments since `since`, workers seen since `workersSince`. */
  load(options: { since: Date; workersSince: Date; recentLimit: number }): Promise<OverviewData>;
}

const count = (n: bigint | number | null) => Number(n ?? 0);

export function createOverviewRepository(prisma: PrismaClient): OverviewRepository {
  return {
    async load({ since, workersSince, recentLimit }) {
      const [projects, apps, finished, median, days, jobs, workers, recentJobs, recentFailures] =
        await Promise.all([
          prisma.project.count({ where: { status: { not: "DELETING" } } }),
          prisma.application.groupBy({ by: ["status"], _count: { _all: true } }),
          prisma.deployment.groupBy({
            by: ["status"],
            where: { status: { in: ["READY", "FAILED"] }, finishedAt: { gte: since } },
            _count: { _all: true },
          }),
          prisma.$queryRaw<Array<{ median: number | null }>>`
            SELECT percentile_cont(0.5) WITHIN GROUP (
              ORDER BY EXTRACT(EPOCH FROM (finished_at - created_at)) * 1000
            ) AS median
            FROM deployments WHERE status = 'READY' AND finished_at >= ${since}`,
          prisma.$queryRaw<Array<{ date: string; ready: bigint; failed: bigint }>>`
            SELECT to_char(finished_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
                   count(*) FILTER (WHERE status = 'READY') AS ready,
                   count(*) FILTER (WHERE status = 'FAILED') AS failed
            FROM deployments
            WHERE status IN ('READY', 'FAILED') AND finished_at >= ${since}
            GROUP BY 1 ORDER BY 1`,
          prisma.$queryRaw<Array<{ pending: bigint; running: bigint; oldest: Date | null }>>`
            SELECT count(*) FILTER (WHERE status = 'PENDING') AS pending,
                   count(*) FILTER (WHERE status = 'CLAIMED') AS running,
                   min(created_at) FILTER (WHERE status = 'PENDING') AS oldest
            FROM jobs WHERE status IN ('PENDING', 'CLAIMED')`,
          prisma.workerHeartbeat.findMany({
            where: { lastSeenAt: { gte: workersSince } },
            orderBy: { lastSeenAt: "desc" },
            take: 20,
          }),
          prisma.$queryRaw<OverviewData["recentJobs"]>`
            SELECT j.id::text AS id, j.kind::text AS kind, j.status::text AS status,
                   p.name AS "projectName", a.name AS "applicationName",
                   a.id::text AS "applicationId", j.last_error_code AS "lastErrorCode",
                   j.updated_at AS "updatedAt"
            FROM jobs j
            LEFT JOIN deployments d ON d.id = j.deployment_id
            LEFT JOIN builds b ON b.id = j.build_id
            LEFT JOIN applications a
              ON a.id = COALESCE(d.application_id, b.application_id, j.application_id)
            LEFT JOIN projects p ON p.id = COALESCE(a.project_id, j.project_id)
            ORDER BY j.updated_at DESC, j.id DESC
            LIMIT ${recentLimit}`,
          prisma.deployment.findMany({
            where: { status: "FAILED", finishedAt: { not: null } },
            orderBy: [{ finishedAt: "desc" }, { id: "desc" }],
            take: recentLimit,
            select: {
              id: true,
              errorCode: true,
              finishedAt: true,
              application: {
                select: { id: true, name: true, project: { select: { name: true } } },
              },
            },
          }),
        ]);

      const statusCount = (rows: Array<{ status: string; _count: { _all: number } }>) =>
        Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
      const finishedByStatus = statusCount(finished);
      return {
        projects,
        appsByStatus: statusCount(apps),
        finished: { ready: finishedByStatus.READY ?? 0, failed: finishedByStatus.FAILED ?? 0 },
        medianDurationMs: median[0]?.median == null ? null : Math.round(Number(median[0].median)),
        days: days.map((d) => ({ date: d.date, ready: count(d.ready), failed: count(d.failed) })),
        jobs: {
          pending: count(jobs[0]?.pending ?? 0),
          running: count(jobs[0]?.running ?? 0),
          oldestPendingAt: jobs[0]?.oldest ?? null,
        },
        workers,
        recentJobs,
        recentFailures: recentFailures.map((f) => ({
          deploymentId: f.id,
          applicationId: f.application.id,
          applicationName: f.application.name,
          projectName: f.application.project.name,
          errorCode: f.errorCode,
          finishedAt: f.finishedAt!,
        })),
      };
    },
  };
}
