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

  it("accepts variables at the limits", () => {
    const env = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`VAR_${i}`, "x".repeat(1000)]),
    );
    expect(() => assertValidAppSpec(sampleSpec({ env }))).not.toThrow();
    expect(() => assertValidAppSpec(sampleSpec({ env: { _X: "", A1: "ü" } }))).not.toThrow();
  });

  it.each<[string, Record<string, string>]>([
    ["lowercase name", { lower: "x" }],
    ["leading digit", { "1A": "x" }],
    ["dash", { "A-B": "x" }],
    ["reserved KUBERNETES_", { KUBERNETES_SERVICE_HOST: "x" }],
    ["reserved MINIPAAS_", { MINIPAAS_APP: "x" }],
    ["long name", { ["A".repeat(129)]: "x" }],
    ["long value", { BIG: "x".repeat(8 * 1024 + 1) }],
    ["too many", Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`V${i}`, ""]))],
    [
      "too large in total",
      Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`V${i}`, "x".repeat(8 * 1024)])),
    ],
  ])("rejects env with %s", (_label, env) => {
    expect(fieldOf({ env })).toBe("env");
  });

  it("never puts a value in the error message", () => {
    try {
      assertValidAppSpec(sampleSpec({ env: { lower: "s3cret-value" } }));
      expect.unreachable();
    } catch (err) {
      expect((err as Error).message).toContain("lower");
      expect((err as Error).message).not.toContain("s3cret-value");
    }
  });
});
