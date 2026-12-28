import { randomBytes } from "node:crypto";
import { envSecretName, workloadName } from "@minipaas/kubernetes";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ApplicationView, DeploymentView, ProjectView } from "../helpers/api-client.js";
import {
  deleteProjectNamespace,
  deploymentEnvFrom,
  dryRunUnsafePod,
  envSecretValues,
  namespacePhase,
  networkPolicies,
  quotaObjects,
  remainingRoutes,
} from "../helpers/cluster.js";
import { getViaIngress } from "../helpers/ingress-http.js";
import { type Platform, startPlatform } from "../helpers/platform.js";
import { workerHealthUrl } from "../helpers/e2e-env.js";
import { pollUntil } from "../helpers/poll.js";

const FIRST_IMAGE = "nginx:1.28-alpine";
const SECOND_IMAGE = "nginx:1.29-alpine";
/** Valid reference that no registry serves. */
const MISSING_IMAGE = "ghcr.io/minipaas-e2e/does-not-exist:1.0.0";

/** Random per run; must reach the pod and never come back from the API. */
const SECRET_VALUE = `e2e-${randomBytes(8).toString("hex")}`;

const FINISHED = new Set(["READY", "FAILED", "CANCELLED"]);

/**
 * The full M1 slice against real processes and the local cluster:
 * API -> DB job -> worker -> Kubernetes -> Traefik -> app.
 * Steps run in order and share state.
 */
describe("deploy lifecycle (API + worker + k3d)", () => {
  const slug = `e2e-${randomBytes(3).toString("hex")}`;
  let platform: Platform;
  let project: ProjectView | undefined;
  let app: ApplicationView;

  const waitForDeployment = (id: string) =>
    pollUntil(
      () => platform.api.getDeployment(id),
      (d: DeploymentView) => FINISHED.has(d.status),
      { timeoutMs: 180_000, intervalMs: 1_000, waitingFor: `deployment ${id} to finish` },
    );

  /** Traefik picks up a new Ingress within a few seconds, so allow a short wait. */
  const waitForServing = (check: (server: string | undefined) => boolean = () => true) =>
    pollUntil(
      () => getViaIngress(app.hostname),
      (res) => res.status === 200 && check(res.headers.server as string | undefined),
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: `${app.hostname} to serve 200` },
    );

  beforeAll(async () => {
    platform = await startPlatform();
  });

  afterEach((context) => {
    if (context.task.result?.state === "fail") console.error(platform?.logs());
  });

  afterAll(async () => {
    if (project) await deleteProjectNamespace(project.namespace, project.id);
    await platform?.stop();
  });

  it("creates a project and an application", async () => {
    project = await platform.api.createProject(`E2E ${slug}`);
    app = await platform.api.createApplication(project.id, {
      name: slug,
      image: FIRST_IMAGE,
      containerPort: 80,
    });

    expect(app.hostname).toBe(`${slug}.localhost`);
    expect(app.status).toBe("NOT_DEPLOYED");
  });

  it("deploys the image and serves it through the ingress", async () => {
    const { deploymentId, status } = await platform.api.deploy(app.id);
    expect(status).toBe("QUEUED");

    const deployment = await waitForDeployment(deploymentId);
    expect(deployment).toMatchObject({ status: "READY", image: FIRST_IMAGE, error: null });

    const res = await waitForServing();
    expect(res.body).toContain("Welcome to nginx");
    expect((await platform.api.getApplication(app.id)).status).toBe("RUNNING");
  });

  it("reports the worker healthy, on its own endpoint and in the admin overview", async () => {
    const ready = await pollUntil(
      () => fetch(`${workerHealthUrl()}/health/ready`),
      (res) => res.status === 200,
      { timeoutMs: 20_000, intervalMs: 500, waitingFor: "the worker to report ready" },
    );
    expect(await ready.json()).toEqual({
      status: "ok",
      checks: { database: { status: "ok" }, kubernetes: { status: "ok" } },
    });
    expect((await fetch(`${workerHealthUrl()}/health/live`)).status).toBe(200);

    // The e2e user is the dev admin.
    const overview = await platform.api.getAdminOverview();
    expect(overview.workers).toEqual([expect.objectContaining({ online: true, clusterOk: true })]);
    expect(overview.apps).toMatchObject({ total: 1, running: 1 });
    expect(overview.deployments.ready).toBe(1);
    expect(overview.deployments.medianDurationMs).toBeGreaterThan(0);
  });

  it("reports live runtime status from the cluster", async () => {
    const runtime = await platform.api.getRuntime(app.id);
    expect(runtime).toMatchObject({ desiredReplicas: 1, readyReplicas: 1 });
    expect(runtime.pods[0]).toMatchObject({ ready: true, reason: null });
  });

  it("applies workload policies to the project namespace", async () => {
    const policies = await networkPolicies(project!.namespace);
    expect(policies.map((p) => p.metadata?.name)).toEqual(["minipaas-ingress"]);
    // An ingress rule without sources would allow everything, so check they reached the server.
    expect(policies[0]?.spec?.ingress?.[0]?._from).toHaveLength(2);
    for (const kind of ["privileged", "hostNetwork", "hostPath"] as const) {
      const rejected = await dryRunUnsafePod(project!.namespace, kind);
      expect(rejected, kind).toMatchObject({ status: 403 });
      expect(rejected.message, kind).toContain("PodSecurity");
    }

    const { quotas, limitRanges } = await quotaObjects(project!.namespace);
    expect(quotas.map((q) => q.metadata?.name)).toEqual(["minipaas-quota"]);
    expect(quotas[0]?.spec?.hard).toMatchObject({ "limits.cpu": "1", pods: "20" });
    // The running app is counted against it.
    expect(quotas[0]?.status?.used?.["limits.cpu"]).toBe("100m");
    // `_default` is client-node's name for `default`: check it reached the server.
    expect(limitRanges[0]?.spec?.limits?.[0]?._default).toEqual({ cpu: "100m", memory: "128Mi" });
  });

  it("refuses a deploy that wouldn't fit the project quota", async () => {
    // The running 100m pod plus a new 1000m pod during the rollout is over the 1000m quota.
    await expect(
      platform.api.deploy(app.id, { resources: { cpuMillicores: 1000, memoryMiB: 128 } }),
    ).rejects.toThrow(/409: .*PROJECT_QUOTA_EXCEEDED/);
  });

  it("returns the app's logs, including the request just made", async () => {
    // Our own GET through Traefik shows up in nginx's access log.
    const logs = await pollUntil(
      () => platform.api.getLogs(app.id),
      (l) => l.pods.some((p) => p.lines.some((line) => line.includes('"GET / HTTP/1.1" 200'))),
      { timeoutMs: 15_000, intervalMs: 500, waitingFor: "the access log line" },
    );
    expect(logs.pods[0]).toMatchObject({ ready: true, truncated: false });
  });

  it("fails a missing image with IMAGE_PULL_FAILED while the running version keeps serving", async () => {
    const { deploymentId } = await platform.api.deploy(app.id, { image: MISSING_IMAGE });

    const deployment = await waitForDeployment(deploymentId);
    expect(deployment.status).toBe("FAILED");
    expect(deployment.error?.code).toBe("IMAGE_PULL_FAILED");
    expect(deployment.error?.message).toMatch(/could not be pulled/);

    expect((await getViaIngress(app.hostname)).status).toBe(200);
    expect((await platform.api.getApplication(app.id)).status).toBe("RUNNING");
    const overview = await platform.api.getAdminOverview();
    expect(overview.recentFailures[0]).toMatchObject({
      applicationId: app.id,
      errorCode: "IMAGE_PULL_FAILED",
    });
    expect(overview.deployments.failed).toBe(1);
  });

  it("saves environment variables without returning the secret", async () => {
    const { variables } = await platform.api.putEnv(app.id, [
      { name: "GREETING", secret: false, value: "hello" },
      { name: "API_TOKEN", secret: true, value: SECRET_VALUE },
    ]);
    expect(variables).toEqual([
      { name: "API_TOKEN", secret: true, value: null, updatedAt: expect.any(String) },
      { name: "GREETING", secret: false, value: "hello", updatedAt: expect.any(String) },
    ]);
    expect(JSON.stringify(variables)).not.toContain(SECRET_VALUE);
  });

  it("rolls out a new version on redeploy", async () => {
    const { deploymentId } = await platform.api.deploy(app.id, { image: SECOND_IMAGE });

    const deployment = await waitForDeployment(deploymentId);
    expect(deployment).toMatchObject({ status: "READY", image: SECOND_IMAGE });

    const res = await waitForServing((server) => server?.startsWith("nginx/1.29") ?? false);
    expect(res.headers.server).toMatch(/^nginx\/1\.29/);
  });

  it("passes the variables to the app through its Secret", async () => {
    const secretName = envSecretName(app.id);
    expect(await deploymentEnvFrom(project!.namespace, workloadName(app.id))).toEqual([secretName]);
    expect(await envSecretValues(project!.namespace, secretName)).toEqual({
      API_TOKEN: SECRET_VALUE,
      GREETING: "hello",
    });
  });

  it("records the app's history in the audit trail", async () => {
    const { items } = await platform.api.getApplicationEvents(app.id);
    // Newest first: three deploys (user) and their outcomes (worker), the variables, creation.
    expect(items.map((e) => e.action)).toEqual([
      "deployment.ready",
      "deployment.queued",
      "application.env_updated",
      "deployment.failed",
      "deployment.queued",
      "deployment.ready",
      "deployment.queued",
      "application.created",
    ]);
    expect(items.find((e) => e.action === "deployment.queued")?.actor?.name).toBe("e2e@localhost");
    expect(items.find((e) => e.action === "deployment.failed")).toMatchObject({
      actor: null,
      metadata: { errorCode: "IMAGE_PULL_FAILED" },
    });
  });

  it("refuses to delete a project that still has apps", async () => {
    const status = await platform.api.status(
      "DELETE",
      `/api/v1/projects/${project!.id}?confirm=${project!.slug}`,
    );
    expect(status).toBe(409);
  });

  it("deletes the app: route, cluster objects, and record are gone", async () => {
    expect(await platform.api.deleteApplication(app.id, app.slug)).toEqual({ status: "DELETING" });

    await pollUntil(
      () => platform.api.status("GET", `/api/v1/applications/${app.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the app record to be deleted" },
    );
    expect(await remainingRoutes(project!.namespace)).toEqual([]);
    const { items } = await platform.api.getProjectEvents(project!.id);
    expect(items.slice(0, 2).map((e) => e.action)).toEqual([
      "application.deleted",
      "application.deletion_requested",
    ]);
    // Traefik answers 404 once no Ingress matches the hostname.
    await pollUntil(
      () => getViaIngress(app.hostname),
      (res) => res.status === 404,
      { timeoutMs: 15_000, intervalMs: 500, waitingFor: `${app.hostname} to stop routing` },
    );
  });

  it("deletes the project and its namespace", async () => {
    expect(await platform.api.deleteProject(project!.id, project!.slug)).toEqual({
      status: "DELETING",
    });

    await pollUntil(
      () => platform.api.status("GET", `/api/v1/projects/${project!.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the project record to be deleted" },
    );
    expect(["Terminating", "gone"]).toContain(await namespacePhase(project!.namespace));
  });
});
