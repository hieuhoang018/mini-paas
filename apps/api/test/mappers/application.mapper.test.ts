import { describe, expect, it } from "vitest";
import { toApplicationDto } from "../../src/mappers/application.mapper.js";
import { makeApplication, makeDeployment } from "../helpers/fixtures.js";

describe("toApplicationDto", () => {
  it("exposes the public shape with ISO dates and the latest deployment", () => {
    const failed = makeDeployment({
      status: "FAILED",
      errorCode: "IMAGE_PULL_FAILED",
      safeErrorMessage: "Image not found",
    });
    const dto = toApplicationDto(
      { ...makeApplication(), latestDeployment: failed },
      "http://web.localhost:8080",
    );
    expect(dto).toMatchObject({
      source: { type: "IMAGE" },
      image: "nginx:1.28-alpine",
      resources: { cpuMillicores: 100, memoryMiB: 128 },
      url: "http://web.localhost:8080",
      createdAt: "2026-11-27T10:00:00.000Z",
      latestDeployment: {
        status: "FAILED",
        error: { code: "IMAGE_PULL_FAILED", message: "Image not found" },
        trigger: "MANUAL",
        commitSha: null,
      },
    });
    expect(dto).not.toHaveProperty("imageReference");
  });
});
