import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import {
  createDeploymentService,
  resolveWorkloadConfig,
} from "../../src/services/deployment.service.js";
import {
  fakeApplicationRepository,
  fakeDeploymentRepository,
} from "../helpers/fake-repositories.js";
import { ADMIN, ALICE, BOB, makeApplication } from "../helpers/fixtures.js";

describe("resolveWorkloadConfig", () => {
  const app = makeApplication({ healthCheckPath: "/healthz" });

  it("uses the app's desired settings when there are no overrides", () => {
    expect(resolveWorkloadConfig(app, {})).toEqual({
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      healthCheckPath: "/healthz",
    });
  });

  it("applies overrides field by field", () => {
    expect(
      resolveWorkloadConfig(app, { image: "nginx:1.29-alpine", resources: { memoryMiB: 256 } }),
    ).toMatchObject({ image: "nginx:1.29-alpine", cpuMillicores: 100, memoryMiB: 256 });
  });

  it("null health path clears it; undefined keeps it", () => {
    expect(resolveWorkloadConfig(app, { healthCheckPath: null }).healthCheckPath).toBeNull();
    expect(resolveWorkloadConfig(app, {}).healthCheckPath).toBe("/healthz");
  });
});

describe("DeploymentService", () => {
  function setup() {
    const app = makeApplication();
    const applications = fakeApplicationRepository([{ app, ownerId: ALICE.id }]);
    const deployments = fakeDeploymentRepository();
    const service = createDeploymentService({
      applications: applications.repo,
      deployments: deployments.repo,
    });
    return { service, app, queued: deployments.queued };
  }

  it("queues the resolved config as requested by the caller", async () => {
    const { service, app, queued } = setup();
    await service.queue(ALICE, app.id, { containerPort: 8080 });
    expect(queued).toEqual([
      {
        applicationId: app.id,
        requestedById: ALICE.id,
        config: expect.objectContaining({ containerPort: 8080, image: app.imageReference }),
        commitSha: null,
      },
    ]);
  });

  it("refuses to deploy someone else's app", async () => {
    const { service, app, queued } = setup();
    await expect(service.queue(BOB, app.id, {})).rejects.toThrow(NotFoundError);
    expect(queued).toHaveLength(0);
  });

  it("lets admins see but not deploy someone else's app", async () => {
    const { service, app, queued } = setup();
    expect((await service.list(ADMIN, app.id, { limit: 20 })).items).toEqual([]);
    await expect(service.queue(ADMIN, app.id, {})).rejects.toMatchObject({ code: "NOT_OWNER" });
    expect(queued).toHaveLength(0);
  });

  it("hides other users' history and deployments", async () => {
    const { service, app } = setup();
    await expect(service.list(BOB, app.id, { limit: 20 })).rejects.toThrow(NotFoundError);
    await expect(service.get(ALICE, "0190a000-0000-7000-8000-00000000dead")).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe("DeploymentService for GitHub apps", () => {
  const DIGEST = `sha256:${"c".repeat(64)}`;
  function setup() {
    const app = makeApplication({
      sourceType: "GITHUB",
      imageReference: "ghcr.io/octo/hello",
      installationId: "0190a000-0000-7000-8000-0000000000f1",
      githubRepoId: 812_345_678n,
      githubRepoFullName: "octo/hello",
      githubBranch: "main",
      githubWorkflowPath: ".github/workflows/minipaas.yml",
    });
    const applications = fakeApplicationRepository([{ app, ownerId: ALICE.id }]);
    const deployments = fakeDeploymentRepository();
    const service = createDeploymentService({
      applications: applications.repo,
      deployments: deployments.repo,
    });
    return { service, app, deployments };
  }

  it.each([
    ["no image", {}],
    ["the tagless repository", { image: "ghcr.io/octo/hello" }],
    ["a tag", { image: "ghcr.io/octo/hello:latest" }],
    ["another repository's digest", { image: `ghcr.io/octo/other@${DIGEST}` }],
  ])("refuses a manual deploy with %s", async (_, overrides) => {
    const { service, app, deployments } = setup();
    await expect(service.queue(ALICE, app.id, overrides)).rejects.toMatchObject({
      statusCode: 400,
      code: "GITHUB_APP_IMAGE",
    });
    expect(deployments.queued).toEqual([]);
  });

  it("redeploys an earlier build's pinned image with that build's commit", async () => {
    const { service, app, deployments } = setup();
    deployments.setCommitForImage("a".repeat(40));
    await service.queue(ALICE, app.id, {
      image: `ghcr.io/octo/hello@${DIGEST}`,
      containerPort: 3000,
    });
    expect(deployments.queued[0]).toMatchObject({
      config: { image: `ghcr.io/octo/hello@${DIGEST}`, containerPort: 3000 },
      commitSha: "a".repeat(40),
    });
  });
});
