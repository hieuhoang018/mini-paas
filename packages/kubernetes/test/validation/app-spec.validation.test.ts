import { describe, expect, it } from "vitest";
import { InvalidAppSpecError } from "../../src/errors/invalid-app-spec.error.js";
import type { AppWorkloadSpec } from "../../src/types/app-spec.types.js";
import { assertValidAppSpec } from "../../src/validation/app-spec.validation.js";
import { sampleSpec } from "../fixtures/app-spec.fixture.js";

function fieldOf(overrides: Partial<AppWorkloadSpec>): string | undefined {
  try {
    assertValidAppSpec(sampleSpec(overrides));
    return undefined;
  } catch (err) {
    expect(err).toBeInstanceOf(InvalidAppSpecError);
    return (err as InvalidAppSpecError).field;
  }
}

describe("assertValidAppSpec", () => {
  it("accepts a valid spec", () => {
    expect(() => assertValidAppSpec(sampleSpec())).not.toThrow();
    expect(() => assertValidAppSpec(sampleSpec({ healthCheckPath: "/healthz" }))).not.toThrow();
  });

  it.each<[string, Partial<AppWorkloadSpec>]>([
    ["projectId", { projectId: "abc" }],
    ["applicationId", { applicationId: "" }],
    ["deploymentId", { deploymentId: "16FD2706-8BAF-433B-82EB-8C7FADA847DA" }],
    ["namespace", { namespace: "kube-system/../x" }],
    ["namespace", { namespace: "Default" }],
    ["hostname", { hostname: "evil host" }],
    ["hostname", { hostname: "*.localhost" }],
    ["image", { image: "" }],
    ["image", { image: "nginx; rm -rf /" }],
    ["healthCheckPath", { healthCheckPath: "health" }],
    ["containerPort", { containerPort: 0 }],
    ["containerPort", { containerPort: 70000 }],
    ["cpuMillicores", { cpuMillicores: 5 }],
    ["cpuMillicores", { cpuMillicores: 2001 }],
    ["memoryMiB", { memoryMiB: 1.5 }],
    ["memoryMiB", { memoryMiB: 99999 }],
    ["replicas", { replicas: 2 }],
  ])("rejects bad %s", (field, overrides) => {
    expect(fieldOf(overrides)).toBe(field);
  });
});
