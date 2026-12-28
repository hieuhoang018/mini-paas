import { describe, expect, it } from "vitest";
import { buildAppResources } from "../../src/builders/app-resources.builder.js";
import { InvalidAppSpecError } from "../../src/errors/invalid-app-spec.error.js";
import { sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildAppResources", () => {
  it("renders every object in the same namespace with ownership labels", () => {
    const resources = buildAppResources(sampleSpec());
    const objects = Object.values(resources);
    expect(objects.map((o) => o.kind)).toEqual([
      "Namespace",
      "NetworkPolicy",
      "ResourceQuota",
      "LimitRange",
      "Secret",
      "Deployment",
      "Service",
      "Ingress",
    ]);
    for (const o of objects) {
      expect(o.metadata?.labels?.["app.kubernetes.io/managed-by"]).toBe("minipaas");
    }
    const namespaced = [
      resources.networkPolicy,
      resources.resourceQuota,
      resources.limitRange,
      resources.envSecret,
      resources.deployment,
      resources.service,
      resources.ingress,
    ];
    for (const o of namespaced) {
      expect(o.metadata?.namespace).toBe(resources.namespace.metadata?.name);
    }
  });

  it("passes ingress options to the NetworkPolicy", () => {
    const { networkPolicy } = buildAppResources(sampleSpec(), { ingressNamespace: "ingress" });
    expect(networkPolicy.spec?.ingress?.[0]?._from?.[1]?.namespaceSelector?.matchLabels).toEqual({
      "kubernetes.io/metadata.name": "ingress",
    });
  });

  it("passes the quota option to the ResourceQuota", () => {
    const { resourceQuota } = buildAppResources(sampleSpec(), {
      quota: { cpuMillicores: 1500, memoryMiB: 2048, pods: 6 },
    });
    expect(resourceQuota.spec?.hard).toMatchObject({
      pods: "6",
      "limits.cpu": "1500m",
      "limits.memory": "2048Mi",
    });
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
