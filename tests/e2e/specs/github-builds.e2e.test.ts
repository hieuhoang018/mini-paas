import { generateKeyPairSync, randomBytes, randomInt } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type {
  ApplicationView,
  BuildView,
  DeploymentView,
  InstallationView,
  ProjectView,
} from "../helpers/api-client.js";
import { deleteProjectNamespace } from "../helpers/cluster.js";
import { type FakeGithub, startFakeGithub } from "../helpers/fake-github.js";
import { sendWebhook, type WorkflowRun, workflowRunPayload } from "../helpers/github-webhooks.js";
import { getViaIngress } from "../helpers/ingress-http.js";
import { assertLocalRegistry, LOCAL_REGISTRY, pushImage } from "../helpers/local-registry.js";
import { type Platform, startPlatform } from "../helpers/platform.js";
import { pollUntil } from "../helpers/poll.js";

const FIRST_IMAGE = "nginx:1.28-alpine";
const SECOND_IMAGE = "nginx:1.29-alpine";

const commitSha = () => randomBytes(20).toString("hex");

/**
 * The M3 slice without github.com: a fake GitHub API for linking and repository checks, signed
 * workflow_run webhooks like GitHub sends, and a local registry standing in for GHCR:
 * webhook -> build -> worker resolves the digest -> deployment -> k3d -> Traefik -> app.
 * Steps run in order and share state.
 */
describe("GitHub builds (fake GitHub + local registry + k3d)", () => {
  const suffix = randomBytes(3).toString("hex");
  const slug = `e2e-gh-${suffix}`;
  const repository = { id: randomInt(100_000_000, 999_999_999), fullName: `e2e-${suffix}/hello` };
  const githubInstallationId = randomInt(10_000_000, 99_999_999);
  const webhookSecret = randomBytes(32).toString("hex");
  const keyDir = mkdtempSync(join(tmpdir(), "minipaas-e2e-"));

  let fakeGithub: FakeGithub;
  let platform: Platform;
  let installation: InstallationView;
  let project: ProjectView | undefined;
  let app: ApplicationView;
  let firstDeployment: DeploymentView;
  let runId = randomInt(1_000_000, 9_000_000);

  const run = (sha: string, message: string): WorkflowRun => ({
    installationId: githubInstallationId,
    repository,
    runId: (runId += 1),
    sha,
    branch: "main",
    message,
  });

  const deliver = (body: Record<string, unknown>, deliveryId?: string) =>
    sendWebhook({ event: "workflow_run", body, secret: webhookSecret, deliveryId });

  /** Sends "in progress" then "completed" for one run, as GitHub does. */
  async function finishRun(r: WorkflowRun, conclusion: "success" | "failure") {
    expect((await deliver(workflowRunPayload(r, { action: "in_progress" }))).status).toBe(202);
    const done = await deliver(workflowRunPayload(r, { action: "completed", conclusion }));
    expect(done.status).toBe(202);
    return done;
  }

  const waitForBuild = (sha: string, settled: (b: BuildView) => boolean) =>
    pollUntil(
      async () => (await platform.api.listBuilds(app.id)).items.find((b) => b.commitSha === sha),
      (b) => b !== undefined && settled(b),
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: `the build of ${sha.slice(0, 7)}` },
    ) as Promise<BuildView>;

  const waitForDeployment = (id: string) =>
    pollUntil(
      () => platform.api.getDeployment(id),
      (d) => ["READY", "FAILED", "CANCELLED"].includes(d.status),
      { timeoutMs: 180_000, intervalMs: 1_000, waitingFor: `deployment ${id} to finish` },
    );

  const waitForServer = (prefix: string) =>
    pollUntil(
      () => getViaIngress(app.hostname),
      (res) => res.status === 200 && String(res.headers.server).startsWith(prefix),
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: `${app.hostname} to serve ${prefix}` },
    );

  beforeAll(async () => {
    await assertLocalRegistry();
    // A throwaway App key: only the fake GitHub ever sees JWTs signed with it.
    const keyPath = join(keyDir, "app.pem");
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    writeFileSync(keyPath, privateKey.export({ type: "pkcs1", format: "pem" }), { mode: 0o600 });

    fakeGithub = await startFakeGithub({
      installationId: githubInstallationId,
      account: { login: `e2e-${suffix}`, type: "User" },
      repositories: [{ ...repository, defaultBranch: "main", branches: ["main"] }],
    });
    platform = await startPlatform({
      apiEnv: {
        GITHUB_APP_ID: "1",
        GITHUB_APP_SLUG: "minipaas-e2e",
        GITHUB_APP_PRIVATE_KEY_PATH: keyPath,
        GITHUB_WEBHOOK_SECRET: webhookSecret,
        GITHUB_API_URL: fakeGithub.url,
        REGISTRY_URL: LOCAL_REGISTRY.url,
      },
      workerEnv: { REGISTRY_URL: LOCAL_REGISTRY.url },
    });
  });

  afterEach((context) => {
    if (context.task.result?.state === "fail") console.error(platform?.logs());
  });

  afterAll(async () => {
    if (project) await deleteProjectNamespace(project.namespace, project.id);
    await platform?.stop();
    await fakeGithub?.stop();
    rmSync(keyDir, { recursive: true, force: true });
  });

  it("links an installation from the install link's state", async () => {
    const { url } = await platform.api.getInstallUrl();
    expect(url).toMatch(/^https:\/\/github\.com\/apps\/minipaas-e2e\/installations\/new\?state=/);
    const state = new URL(url).searchParams.get("state")!;

    installation = await platform.api.linkInstallation(String(githubInstallationId), state);
    expect(installation).toMatchObject({
      githubInstallationId: String(githubInstallationId),
      accountLogin: `e2e-${suffix}`,
    });
    const { items } = await platform.api.listRepositories(installation.id);
    expect(items).toEqual([
      {
        id: String(repository.id),
        fullName: repository.fullName,
        defaultBranch: "main",
        private: false,
      },
    ]);
  });

  it("creates an app from the repository", async () => {
    project = await platform.api.createProject(`E2E ${slug}`);
    app = await platform.api.createApplication(project.id, {
      name: slug,
      containerPort: 80,
      github: { installationId: installation.id, repositoryId: String(repository.id) },
    });

    expect(app.source.type).toBe("GITHUB");
    expect(app.image).toBe(`${LOCAL_REGISTRY.host}/${repository.fullName}`);
    expect(app.status).toBe("NOT_DEPLOYED");
    // The API authenticated as the App and as the installation, never anonymously.
    expect(fakeGithub.requests).toContain(`GET /repos/${repository.fullName}/branches/main`);
  });

  it("refuses a webhook with a wrong signature and records nothing", async () => {
    const forged = await sendWebhook({
      event: "workflow_run",
      body: workflowRunPayload(run(commitSha(), "Forged"), { action: "in_progress" }),
      secret: "not-the-webhook-secret-at-all",
    });
    expect(forged.status).toBe(401);
    expect((await platform.api.listBuilds(app.id)).items).toEqual([]);
  });

  it("deploys a successful build pinned to the digest it pushed", async () => {
    const sha = commitSha();
    const digest = await pushImage(FIRST_IMAGE, repository.fullName, sha);
    await finishRun(run(sha, "Add health endpoint\n\nLonger body"), "success");

    const build = await waitForBuild(sha, (b) => b.deploymentId !== null);
    expect(build).toMatchObject({
      status: "SUCCEEDED",
      imageDigest: digest,
      deployErrorCode: null,
    });

    firstDeployment = await waitForDeployment(build.deploymentId!);
    expect(firstDeployment).toMatchObject({
      status: "READY",
      image: `${LOCAL_REGISTRY.host}/${repository.fullName}@${digest}`,
      trigger: "GITHUB_BUILD",
      commitSha: sha,
      build: { id: build.id, commitMessage: "Add health endpoint" },
    });
    const res = await waitForServer("nginx/1.28");
    expect(res.body).toContain("Welcome to nginx");
  });

  it("ignores GitHub redelivering an event", async () => {
    const r = run(commitSha(), "Redelivered");
    const body = workflowRunPayload(r, { action: "in_progress" });
    const first = await deliver(body);
    expect(first.status).toBe(202);
    expect((await deliver(body, first.deliveryId)).body).toEqual({ status: "duplicate" });
    expect(
      (await platform.api.listBuilds(app.id)).items.filter((b) => b.commitSha === r.sha),
    ).toHaveLength(1);
  });

  it("records a failed build without deploying it", async () => {
    const sha = commitSha();
    await finishRun(run(sha, "Break the build"), "failure");

    const build = await waitForBuild(sha, (b) => b.status === "FAILED");
    expect(build.deploymentId).toBeNull();
    const current = await platform.api.getApplication(app.id);
    expect(current).toMatchObject({
      status: "RUNNING",
      latestDeployment: { id: firstDeployment.id },
    });
  });

  it("explains a successful build whose image was never pushed", async () => {
    const sha = commitSha();
    await finishRun(run(sha, "Forgot to push"), "success");

    const build = await waitForBuild(sha, (b) => b.deployErrorCode !== null);
    expect(build).toMatchObject({ status: "SUCCEEDED", deployErrorCode: "IMAGE_NOT_FOUND" });
    expect(build.deploymentId).toBeNull();
    expect((await getViaIngress(app.hostname)).status).toBe(200);
  });

  it("rolls out the next successful build", async () => {
    const sha = commitSha();
    const digest = await pushImage(SECOND_IMAGE, repository.fullName, sha);
    await finishRun(run(sha, "Upgrade nginx"), "success");

    const build = await waitForBuild(sha, (b) => b.deploymentId !== null);
    const deployment = await waitForDeployment(build.deploymentId!);
    expect(deployment).toMatchObject({ status: "READY", commitSha: sha });
    expect(deployment.image.endsWith(`@${digest}`)).toBe(true);
    await waitForServer("nginx/1.29");
  });

  it("records the builds in the app's audit trail", async () => {
    const { items } = await platform.api.getApplicationEvents(app.id);
    // Newest first. The redelivered run never finished, so it has no event.
    expect(items.map((e) => e.action)).toEqual([
      "deployment.ready",
      "deployment.queued",
      "build.succeeded",
      "build.not_deployed",
      "build.succeeded",
      "build.failed",
      "deployment.ready",
      "deployment.queued",
      "build.succeeded",
      "application.created",
    ]);
    expect(items.find((e) => e.action === "build.not_deployed")?.metadata).toMatchObject({
      reason: "IMAGE_NOT_FOUND",
    });
  });

  it("deletes the app and the project", async () => {
    await platform.api.deleteApplication(app.id, app.slug);
    await pollUntil(
      () => platform.api.status("GET", `/api/v1/applications/${app.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the app record to be deleted" },
    );
    await platform.api.deleteProject(project!.id, project!.slug);
    await pollUntil(
      () => platform.api.status("GET", `/api/v1/projects/${project!.id}`),
      (code) => code === 404,
      { timeoutMs: 30_000, intervalMs: 500, waitingFor: "the project record to be deleted" },
    );
  });
});
