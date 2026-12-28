import { describe, expect, it } from "vitest";
import type { OverviewRepository } from "../../src/repositories/overview.repository.js";
import { createAdminOverviewService } from "../../src/services/admin-overview.service.js";
import type { OverviewData } from "../../src/types/overview.types.js";
import { ADMIN, ALICE } from "../helpers/fixtures.js";

const NOW = new Date("2026-12-28T12:00:00.000Z");

function setup(data: Partial<OverviewData> = {}) {
  const calls: Array<Parameters<OverviewRepository["load"]>[0]> = [];
  const overview: OverviewRepository = {
    async load(options) {
      calls.push(options);
      return {
        projects: 2,
        appsByStatus: { RUNNING: 3, FAILED: 1, NOT_DEPLOYED: 1 },
        finished: { ready: 9, failed: 1 },
        medianDurationMs: 34_000,
        days: [{ date: "2026-12-28", ready: 2, failed: 1 }],
        jobs: { pending: 2, running: 1, oldestPendingAt: new Date("2026-12-28T11:59:00.000Z") },
        workers: [
          {
            workerId: "w-new",
            startedAt: new Date("2026-12-28T11:00:00.000Z"),
            lastSeenAt: new Date("2026-12-28T11:59:50.000Z"),
            clusterOk: true,
          },
          {
            workerId: "w-old",
            startedAt: new Date("2026-12-28T09:00:00.000Z"),
            lastSeenAt: new Date("2026-12-28T10:00:00.000Z"),
            clusterOk: false,
          },
        ],
        recentJobs: [],
        recentFailures: [],
        ...data,
      };
    },
  };
  return { service: createAdminOverviewService({ overview, now: () => NOW }), calls };
}

describe("AdminOverviewService", () => {
  it("is for admins only", async () => {
    await expect(setup().service.overview(ALICE)).rejects.toMatchObject({
      statusCode: 403,
      code: "ADMIN_ONLY",
    });
  });

  it("totals apps, rates deployments, fills the chart, and marks workers online", async () => {
    const { service, calls } = setup();
    const dto = await service.overview(ADMIN);
    expect(calls[0]?.since.toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(dto.apps).toEqual({ total: 5, running: 3, failed: 1, deploying: 0 });
    expect(dto.deployments).toMatchObject({
      days: 14,
      ready: 9,
      failed: 1,
      successRate: 0.9,
      medianDurationMs: 34_000,
    });
    expect(dto.deployments.daily).toHaveLength(14);
    expect(dto.deployments.daily.at(-1)).toEqual({ date: "2026-12-28", ready: 2, failed: 1 });
    expect(dto.jobs).toEqual({
      pending: 2,
      running: 1,
      oldestPendingAt: "2026-12-28T11:59:00.000Z",
    });
    expect(dto.workers.map((w) => [w.id, w.online, w.clusterOk])).toEqual([
      ["w-new", true, true],
      ["w-old", false, false],
    ]);
  });

  it("has no success rate when nothing finished", async () => {
    const dto = await setup({ finished: { ready: 0, failed: 0 } }).service.overview(ADMIN);
    expect(dto.deployments.successRate).toBeNull();
  });
});
