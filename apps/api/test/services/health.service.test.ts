import { describe, expect, it } from "vitest";
import { getLiveness, getReadiness } from "../../src/services/health.service.js";

describe("health service", () => {
  it("reports liveness", () => {
    expect(getLiveness()).toEqual({ status: "ok" });
  });

  it("reports ready when there are no failing checks", async () => {
    await expect(getReadiness()).resolves.toEqual({ status: "ok", checks: {} });
  });
});
