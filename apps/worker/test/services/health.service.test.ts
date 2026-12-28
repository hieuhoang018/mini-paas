import { describe, expect, it } from "vitest";
import { workerReadiness } from "../../src/services/health.service.js";

const NOW = 1_000_000;

describe("workerReadiness", () => {
  it("is ready when the database and cluster answered recently", () => {
    expect(
      workerReadiness({ startedAt: 0, databaseOkAt: NOW - 5_000, clusterOkAt: NOW - 5_000 }, NOW),
    ).toEqual({
      status: "ok",
      checks: { database: { status: "ok" }, kubernetes: { status: "ok" } },
    });
  });

  it("isn't ready before the first heartbeat", () => {
    const report = workerReadiness({ startedAt: NOW, databaseOkAt: null, clusterOkAt: null }, NOW);
    expect(report.status).toBe("error");
    expect(report.checks.database).toEqual({ status: "error", message: "not checked yet" });
  });

  it("isn't ready when one check went stale", () => {
    const report = workerReadiness(
      { startedAt: 0, databaseOkAt: NOW - 1_000, clusterOkAt: NOW - 31_000 },
      NOW,
    );
    expect(report).toEqual({
      status: "error",
      checks: {
        database: { status: "ok" },
        kubernetes: { status: "error", message: "no recent success" },
      },
    });
  });
});
