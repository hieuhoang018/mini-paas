import { describe, expect, it } from "vitest";
import { getLiveness, getReadiness } from "../../src/services/health.service.js";

describe("health service", () => {
  it("reports liveness", () => {
    expect(getLiveness()).toEqual({ status: "ok" });
  });

  it("is ready with no checks", async () => {
    await expect(getReadiness({})).resolves.toEqual({ status: "ok", checks: {} });
  });

  it("is not ready if any check fails", async () => {
    const report = await getReadiness({
      database: async () => ({ status: "ok" }),
      cluster: async () => ({ status: "error" }),
    });
    expect(report.status).toBe("error");
    expect(report.checks).toEqual({ database: { status: "ok" }, cluster: { status: "error" } });
  });

  it("treats a check that throws as failed instead of crashing", async () => {
    const report = await getReadiness({
      database: async () => {
        throw new Error("boom: postgresql://user:secret@host");
      },
    });
    expect(report).toEqual({
      status: "error",
      checks: { database: { status: "error", message: "check failed" } },
    });
  });
});
