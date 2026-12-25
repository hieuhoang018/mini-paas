/**
 * Keeps the builders in line with the hand-written M0 demo, which is verified on a real
 * cluster (pnpm demo:smoke). Names and labels differ by design, so only the parts that
 * affect behaviour are compared.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { V1Deployment, V1Ingress, V1Service } from "@kubernetes/client-node";
import { buildAppResources } from "../../src/builders/app-resources.builder.js";
import { sampleSpec } from "../fixtures/app-spec.fixture.js";

const demoDir = new URL("../../../../infra/local/manifests/hello/", import.meta.url);
const loadDemo = <T>(file: string): T =>
  parse(readFileSync(fileURLToPath(new URL(file, demoDir)), "utf8")) as T;

const demo = {
  deployment: loadDemo<V1Deployment>("deployment.yaml"),
  service: loadDemo<V1Service>("service.yaml"),
  ingress: loadDemo<V1Ingress>("ingress.yaml"),
};
const built = buildAppResources(sampleSpec({ healthCheckPath: "/" }));

describe("builders match the verified M0 demo", () => {
  it("Deployment rollout settings", () => {
    const pick = (d: V1Deployment) => ({
      replicas: d.spec?.replicas,
      progressDeadlineSeconds: d.spec?.progressDeadlineSeconds,
      revisionHistoryLimit: d.spec?.revisionHistoryLimit,
      strategy: d.spec?.strategy,
    });
    expect(pick(built.deployment)).toEqual(pick(demo.deployment));
  });

  it("pod and container security, resources, ports, probes", () => {
    const pick = (d: V1Deployment) => {
      const pod = d.spec?.template.spec;
      // envFrom is MiniPaaS's own Secret; the demo has no variables.
      const { name: _name, envFrom: _envFrom, ...container } = pod?.containers[0] ?? { name: "" };
      return {
        automountServiceAccountToken: pod?.automountServiceAccountToken,
        enableServiceLinks: pod?.enableServiceLinks,
        securityContext: pod?.securityContext,
        container,
      };
    };
    expect(pick(built.deployment)).toEqual(pick(demo.deployment));
  });

  it("Service shape (selector aside)", () => {
    const pick = (s: V1Service) => ({ type: s.spec?.type, ports: s.spec?.ports });
    expect(pick(built.service)).toEqual(pick(demo.service));
  });

  it("Ingress shape (backend name aside)", () => {
    const pick = (i: V1Ingress) => {
      const rule = i.spec?.rules?.[0];
      const path = rule?.http?.paths[0];
      return {
        ingressClassName: i.spec?.ingressClassName,
        host: rule?.host,
        path: path?.path,
        pathType: path?.pathType,
        port: path?.backend.service?.port,
      };
    };
    expect(pick(built.ingress)).toEqual(pick(demo.ingress));
  });
});
