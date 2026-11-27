import { describe, expect, it } from "vitest";
import { createApplicationBodySchema } from "../../src/schemas/application.schemas.js";
import { createDeploymentBodySchema } from "../../src/schemas/deployment.schemas.js";
import { createProjectBodySchema } from "../../src/schemas/project.schemas.js";

describe("createProjectBodySchema", () => {
  it("trims the name and keeps slug optional", () => {
    expect(createProjectBodySchema.parse({ name: "  Shop " })).toEqual({ name: "Shop" });
  });

  it("rejects unknown fields", () => {
    expect(
      createProjectBodySchema.safeParse({ name: "x", namespaceName: "kube-system" }).success,
    ).toBe(false);
  });
});

describe("createApplicationBodySchema", () => {
  const valid = { name: "Web", image: "nginx:alpine", containerPort: 80 };

  it("accepts the minimal body", () => {
    expect(createApplicationBodySchema.parse(valid)).toEqual(valid);
  });

  it.each([
    { containerPort: 0 },
    { containerPort: 80.5 },
    { resources: { cpuMillicores: 5 } },
    { resources: { memoryMiB: 99999 } },
    { resources: { gpu: 1 } },
    { healthCheckPath: "health" },
    { replicas: 3 },
    { hostname: "evil.example.com" },
  ])("rejects %j", (patch) => {
    expect(createApplicationBodySchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});

describe("createDeploymentBodySchema", () => {
  it("treats a missing body as no overrides", () => {
    expect(createDeploymentBodySchema.parse(undefined)).toEqual({});
  });

  it("allows null healthCheckPath to switch back to TCP probes", () => {
    expect(createDeploymentBodySchema.parse({ healthCheckPath: null })).toEqual({
      healthCheckPath: null,
    });
  });

  it("rejects unknown fields", () => {
    expect(createDeploymentBodySchema.safeParse({ namespace: "x" }).success).toBe(false);
  });
});
