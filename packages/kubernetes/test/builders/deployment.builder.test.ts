import { describe, expect, it } from "vitest";
import { buildDeployment } from "../../src/builders/deployment.builder.js";
import { APPLICATION_ID, DEPLOYMENT_ID, sampleSpec } from "../fixtures/app-spec.fixture.js";

describe("buildDeployment", () => {
  const deployment = buildDeployment(sampleSpec());
  const podSpec = deployment.spec?.template.spec;
  const container = podSpec?.containers[0];

  it("names and places the Deployment from IDs, not user input", () => {
    expect(deployment.metadata).toMatchObject({
      name: "app-7c9e66797425",
      namespace: "mp-0f8fad5bd9cb",
      labels: { "app.kubernetes.io/managed-by": "minipaas" },
      annotations: { "minipaas.dev/deployment-id": DEPLOYMENT_ID },
    });
  });

  it("selects pods by the stable application ID only", () => {
    expect(deployment.spec?.selector.matchLabels).toEqual({
      "minipaas.dev/application-id": APPLICATION_ID,
    });
    expect(deployment.spec?.template.metadata?.labels).toMatchObject(
      deployment.spec?.selector.matchLabels ?? {},
    );
  });

  it("stamps the deployment ID on the pod template so every redeploy rolls out", () => {
    const a = buildDeployment(sampleSpec());
    const b = buildDeployment(sampleSpec({ deploymentId: "9b2e0c7e-1d51-4a43-9c2f-0b8f3a6d7e21" }));
    expect(a.spec?.template.metadata?.annotations).not.toEqual(
      b.spec?.template.metadata?.annotations,
    );
  });

  it("never removes the old pod before the new one is ready", () => {
    expect(deployment.spec?.strategy).toEqual({
      type: "RollingUpdate",
      rollingUpdate: { maxUnavailable: 0, maxSurge: 1 },
    });
  });

  it("applies the security baseline", () => {
    expect(podSpec?.automountServiceAccountToken).toBe(false);
    expect(podSpec?.enableServiceLinks).toBe(false);
    expect(podSpec?.securityContext?.seccompProfile?.type).toBe("RuntimeDefault");
    expect(container?.securityContext?.allowPrivilegeEscalation).toBe(false);
    expect(container?.securityContext?.capabilities).toEqual({
      drop: ["ALL"],
      add: ["NET_BIND_SERVICE", "CHOWN", "SETUID", "SETGID"],
    });
    expect(container?.securityContext?.privileged).toBeUndefined();
    expect(podSpec?.hostNetwork).toBeUndefined();
    expect(podSpec?.hostPID).toBeUndefined();
    expect(podSpec?.hostIPC).toBeUndefined();
    expect(podSpec?.volumes).toBeUndefined();
    expect(container?.envFrom).toEqual([{ secretRef: { name: "app-7c9e66797425-env" } }]);
    expect(container?.env).toBeUndefined();
    expect(podSpec?.hostNetwork).toBeUndefined();
    expect(podSpec?.volumes).toBeUndefined();
  });

  it("sets requests equal to limits", () => {
    expect(container?.resources).toEqual({
      requests: { cpu: "100m", memory: "128Mi" },
      limits: { cpu: "100m", memory: "128Mi" },
    });
  });

  it("uses a TCP probe by default", () => {
    expect(container?.readinessProbe?.tcpSocket).toEqual({ port: "http" });
    expect(container?.readinessProbe?.httpGet).toBeUndefined();
    expect(container?.livenessProbe?.tcpSocket).toEqual({ port: "http" });
  });

  it("uses an HTTP probe when a health path is configured", () => {
    const c = buildDeployment(sampleSpec({ healthCheckPath: "/healthz" })).spec?.template.spec
      ?.containers[0];
    expect(c?.readinessProbe?.httpGet).toEqual({ path: "/healthz", port: "http" });
    expect(c?.readinessProbe?.tcpSocket).toBeUndefined();
  });

  it("exposes the configured container port", () => {
    const c = buildDeployment(sampleSpec({ containerPort: 3000 })).spec?.template.spec
      ?.containers[0];
    expect(c?.ports).toEqual([{ name: "http", containerPort: 3000 }]);
  });
});
