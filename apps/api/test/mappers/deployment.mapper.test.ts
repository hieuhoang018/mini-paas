import { describe, expect, it } from "vitest";
import { toDeploymentDto } from "../../src/mappers/deployment.mapper.js";
import { makeDeployment } from "../helpers/fixtures.js";

describe("toDeploymentDto", () => {
  it("has no duration while the deployment runs", () => {
    expect(toDeploymentDto(makeDeployment()).durationMs).toBeNull();
  });

  it("measures queued to finished", () => {
    const createdAt = new Date("2026-12-28T10:00:00.000Z");
    const dto = toDeploymentDto(
      makeDeployment({
        status: "READY",
        createdAt,
        startedAt: new Date("2026-12-28T10:00:02.000Z"),
        finishedAt: new Date("2026-12-28T10:00:34.500Z"),
      }),
    );
    expect(dto.durationMs).toBe(34_500);
  });
});
