import { describe, expect, it } from "vitest";
import { buildNetworkPolicy } from "../../src/builders/network-policy.builder.js";
import { PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("buildNetworkPolicy", () => {
  it("allows ingress only from the same project and Traefik, egress untouched", () => {
    expect(buildNetworkPolicy("mp-0f8fad5bd9cb", PROJECT_ID)).toEqual({
      apiVersion: "networking.k8s.io/v1",
      kind: "NetworkPolicy",
      metadata: {
        name: "minipaas-ingress",
        namespace: "mp-0f8fad5bd9cb",
        labels: {
          "app.kubernetes.io/managed-by": "minipaas",
          "minipaas.dev/project-id": PROJECT_ID,
        },
      },
      spec: {
        podSelector: {},
        policyTypes: ["Ingress"],
        ingress: [
          {
            _from: [
              { podSelector: {} },
              {
                namespaceSelector: {
                  matchLabels: { "kubernetes.io/metadata.name": "kube-system" },
                },
                podSelector: { matchLabels: { "app.kubernetes.io/name": "traefik" } },
              },
            ],
          },
        ],
      },
    });
  });

  it("uses a configured ingress controller namespace and labels", () => {
    const policy = buildNetworkPolicy("mp-0f8fad5bd9cb", PROJECT_ID, {
      ingressNamespace: "ingress-nginx",
      ingressPodLabels: { "app.kubernetes.io/name": "ingress-nginx" },
    });
    expect(policy.spec?.ingress?.[0]?._from?.[1]).toEqual({
      namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "ingress-nginx" } },
      podSelector: { matchLabels: { "app.kubernetes.io/name": "ingress-nginx" } },
    });
  });

  it("does not share the default label object between calls", () => {
    const a = buildNetworkPolicy("mp-a", PROJECT_ID);
    a.spec!.ingress![0]!._from![1]!.podSelector!.matchLabels!.extra = "x";
    const b = buildNetworkPolicy("mp-b", PROJECT_ID);
    expect(b.spec?.ingress?.[0]?._from?.[1]?.podSelector?.matchLabels).toEqual({
      "app.kubernetes.io/name": "traefik",
    });
  });
});
