import { describe, expect, it } from "vitest";
import { buildAppResources } from "../../src/builders/app-resources.builder.js";
import { InvalidAppSpecError } from "../../src/errors/invalid-app-spec.error.js";
import { sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildAppResources", () => {
  it("renders all four objects in the same namespace with ownership labels", () => {
    const resources = buildAppResources(sampleSpec());
    const objects = Object.values(resources);
    expect(objects.map((o) => o.kind)).toEqual(["Namespace", "Deployment", "Service", "Ingress"]);
    for (const o of objects) {
      expect(o.metadata?.labels?.["app.kubernetes.io/managed-by"]).toBe("minipaas");
    }
    for (const o of [resources.deployment, resources.service, resources.ingress]) {
      expect(o.metadata?.namespace).toBe(resources.namespace.metadata?.name);
    }
  });

  it("is deterministic for the same input", () => {
    expect(buildAppResources(sampleSpec())).toEqual(buildAppResources(sampleSpec()));
  });

  it("validates before building", () => {
    expect(() => buildAppResources(sampleSpec({ namespace: "kube-system!" }))).toThrow(
      InvalidAppSpecError,
    );
  });
});
