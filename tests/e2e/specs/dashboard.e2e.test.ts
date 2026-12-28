import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ApplicationView, DeploymentView, ProjectView } from "../helpers/api-client.js";
import { deleteProjectNamespace } from "../helpers/cluster.js";
import { type Dashboard, startDashboard, visibleText } from "../helpers/dashboard.js";
import { webBaseUrl } from "../helpers/e2e-env.js";
import { type Platform, startPlatform } from "../helpers/platform.js";
import { pollUntil } from "../helpers/poll.js";

const IMAGE = "nginx:1.29-alpine";

/** `dep_` + last 6 hex digits, as the dashboard shows deployment ids. */
const shortId = (id: string) => `dep_${id.replace(/-/g, "").slice(-6)}`;

/**
 * Smoke test for the built dashboard against the real API, worker, and cluster: pages render
 * platform data on the server, and the browser's same-origin `/api` proxy reaches the API.
 * Interactive behaviour is covered by the component tests in apps/web.
 */
describe("dashboard (next start + API + worker + k3d)", () => {
  const slug = `e2e-web-${randomBytes(3).toString("hex")}`;
  let platform: Platform;
  let dashboard: Dashboard | undefined;
  let project: ProjectView | undefined;
  let app: ApplicationView;
  let deployment: DeploymentView;

  beforeAll(async () => {
    platform = await startPlatform();
    dashboard = await startDashboard();

    project = await platform.api.createProject(`E2E ${slug}`);
    app = await platform.api.createApplication(project.id, {
      name: slug,
      image: IMAGE,
      containerPort: 80,
    });
    const { deploymentId } = await platform.api.deploy(app.id);
    deployment = await pollUntil(
      () => platform.api.getDeployment(deploymentId),
      (d) => d.status === "READY" || d.status === "FAILED",
      { timeoutMs: 180_000, intervalMs: 1_000, waitingFor: "the deployment to finish" },
    );
    expect(deployment.status).toBe("READY");
  }, 240_000);

  afterEach((context) => {
    if (context.task.result?.state === "fail") {
      console.error(platform?.logs(), `\n----- web -----\n${dashboard?.process.logs() ?? ""}`);
    }
  });

  afterAll(async () => {
    if (project) await deleteProjectNamespace(project.namespace, project.id);
    await dashboard?.stop();
    await platform?.stop();
  });

  it("lists the project with its running app on the home page", async () => {
    const { status, html } = await dashboard!.page("/");
    const text = visibleText(html);
    expect(status).toBe(200);
    expect(text).toContain(`E2E ${slug}`);
    expect(text).toContain(project!.namespace);
    expect(text).toContain("1 application · 1 Running");
  });

  it("serves the page's scripts and styles", async () => {
    const { html } = await dashboard!.page("/");
    const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g)].map(
      (m) => m[1]!,
    );
    expect(assets.length).toBeGreaterThan(0);
    for (const asset of assets.slice(0, 5)) {
      expect((await fetch(`${webBaseUrl()}${asset}`)).status, asset).toBe(200);
    }
  });

  it("shows the project's apps and activity", async () => {
    const text = visibleText((await dashboard!.page(`/projects/${project!.id}`)).html);
    expect(text).toContain(slug);
    expect(text).toContain("Running");
    expect(text).toContain(app.url);
    expect(text).toContain(`Deployment ${shortId(deployment.id)} reached Ready`);
  });

  it("shows the app's status, URL, and latest deployment", async () => {
    const text = visibleText((await dashboard!.page(`/apps/${app.id}`)).html);
    expect(text).toContain("Running");
    expect(text).toContain(app.url);
    expect(text).toContain(IMAGE);
    expect(text).toContain(shortId(deployment.id));
  });

  it("shows deploy history and deployment details", async () => {
    const history = visibleText((await dashboard!.page(`/apps/${app.id}/deploys`)).html);
    expect(history).toContain(shortId(deployment.id));
    expect(history).toContain("Current");

    const details = visibleText(
      (await dashboard!.page(`/apps/${app.id}/deploys/${deployment.id}`)).html,
    );
    expect(details).toContain("Ready");
    expect(details).toContain("TCP connect");
  });

  it("reaches the API through the dashboard's /api proxy", async () => {
    const cluster = await dashboard!.proxied<{ status: string }>("/cluster");
    expect(cluster).toMatchObject({ status: 200, body: { status: "reachable" } });

    const runtime = await dashboard!.proxied<{ readyReplicas: number }>(
      `/applications/${app.id}/runtime`,
    );
    expect(runtime).toMatchObject({ status: 200, body: { readyReplicas: 1 } });

    const logs = await dashboard!.proxied<{ pods: Array<{ lines: string[] }> }>(
      `/applications/${app.id}/logs?tail=50`,
    );
    expect(logs.status).toBe(200);
    expect(logs.body.pods[0]?.lines.join("\n")).toContain("nginx");
  });

  it("passes API errors through the proxy unchanged", async () => {
    const missing = await dashboard!.proxied<{ error: { code: string } }>(
      `/applications/${randomUUID()}`,
    );
    expect(missing).toMatchObject({ status: 404, body: { error: { code: "NOT_FOUND" } } });
  });

  it("explains on the GitHub page that GitHub isn't set up", async () => {
    // The e2e API runs without GitHub App settings.
    const { status, html } = await dashboard!.page("/github");
    expect(status).toBe(200);
    expect(html).toContain("The server has no GitHub App configured.");
  });

  it("renders the admin overview for the dev admin", async () => {
    const { status, html } = await dashboard!.page("/admin");
    expect(status).toBe(200);
    expect(html).toContain("Finished deployments per day");
    expect(html).toContain("Cluster and workers");
  });

  it("answers 404 with the not-found page for an unknown app", async () => {
    const { status, html } = await dashboard!.page(`/apps/${randomUUID()}`);
    expect(status).toBe(404);
    // Next 16 sends a notFound() from a dynamic page in the RSC payload and renders it in
    // the browser, so look in the raw response rather than the server-rendered text.
    expect(html).toContain("doesn't exist, or it was deleted.");
  });
});
