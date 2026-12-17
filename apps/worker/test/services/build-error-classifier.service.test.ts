import { RegistryUnavailableError } from "@minipaas/github";
import { describe, expect, it } from "vitest";
import { classifyBuildError } from "../../src/services/build-error-classifier.service.js";

describe("classifyBuildError", () => {
  it("retries an unreachable registry under its own code", () => {
    expect(classifyBuildError(new RegistryUnavailableError("down"))).toMatchObject({
      code: "REGISTRY_UNAVAILABLE",
      retryable: true,
    });
  });

  it("retries anything else as an internal error", () => {
    expect(classifyBuildError(new Error("db hiccup"))).toMatchObject({
      code: "INTERNAL_ERROR",
      retryable: true,
    });
  });
});
