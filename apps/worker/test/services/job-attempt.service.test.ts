import { describe, expect, it } from "vitest";
import { gaveUpFailure } from "../../src/services/job-attempt.service.js";
import { makeJob } from "../helpers/fixtures.js";

describe("gaveUpFailure", () => {
  it("keeps the last deployment error code", () => {
    expect(gaveUpFailure(makeJob({ lastErrorCode: "K8S_UNAVAILABLE" })).code).toBe(
      "K8S_UNAVAILABLE",
    );
  });

  it("falls back to INTERNAL_ERROR for no code or a build-only code", () => {
    expect(gaveUpFailure(makeJob()).code).toBe("INTERNAL_ERROR");
    expect(gaveUpFailure(makeJob({ lastErrorCode: "REGISTRY_UNAVAILABLE" })).code).toBe(
      "INTERNAL_ERROR",
    );
  });
});
