import { describe, expect, it } from "vitest";
import { buildLimitRange } from "../../src/builders/limit-range.builder.js";
import { LIMITS } from "../../src/constants/limits.js";
import { PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("buildLimitRange", () => {
  it("bounds containers to the range the API accepts, with defaults", () => {
    const range = buildLimitRange("mp-0f8fad5bd9cb", PROJECT_ID);
    expect(range.metadata).toEqual({
      name: "minipaas-limits",
      namespace: "mp-0f8fad5bd9cb",
      labels: { "app.kubernetes.io/managed-by": "minipaas", "minipaas.dev/project-id": PROJECT_ID },
    });
    expect(range.spec?.limits).toEqual([
      {
        type: "Container",
        min: { cpu: `${LIMITS.cpuMillicores.min}m`, memory: `${LIMITS.memoryMiB.min}Mi` },
        max: { cpu: `${LIMITS.cpuMillicores.max}m`, memory: `${LIMITS.memoryMiB.max}Mi` },
        _default: { cpu: "100m", memory: "128Mi" },
        defaultRequest: { cpu: "100m", memory: "128Mi" },
      },
    ]);
  });
});
