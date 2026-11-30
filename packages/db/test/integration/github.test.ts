import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createApplication,
  createBuild,
  createGithubApplication,
  createInstallation,
  createProject,
  createUser,
  githubId,
  queueDeployment,
} from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

const UNIQUE_VIOLATION = { code: "P2002" };

async function githubApp() {
  const user = await createUser(prisma);
  const project = await createProject(prisma, user.id);
  const installation = await createInstallation(prisma, user.id);
  const app = await createGithubApplication(prisma, project.id, installation.id);
  return { user, project, installation, app };
}

describe("defaults", () => {
  it("apps are image apps and deployments are manual unless set", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    const deployment = await queueDeployment(prisma, app.id, user.id);
    expect(app).toMatchObject({ sourceType: "IMAGE", installationId: null, githubRepoId: null });
    expect(deployment).toMatchObject({ trigger: "MANUAL", commitSha: null });
  });

  it("a new build is QUEUED, attempt 1, with no digest or deployment", async () => {
    const { app } = await githubApp();
    const build = await createBuild(prisma, app.id);
    expect(build).toMatchObject({
      status: "QUEUED",
      runAttempt: 1,
      imageDigest: null,
      deploymentId: null,
    });
  });

  it("stores GitHub ids beyond the int32 range", async () => {
    const { installation, app } = await githubApp();
    expect(installation.githubInstallationId).toBeGreaterThan(2n ** 31n);
    const found = await prisma.application.findFirstOrThrow({
      where: { githubRepoId: app.githubRepoId },
    });
    expect(found.id).toBe(app.id);
  });
});

describe("application source (CHECK constraint)", () => {
  it("an image app can't carry GitHub fields", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    await expect(
      prisma.application.update({ where: { id: app.id }, data: { githubBranch: "main" } }),
    ).rejects.toThrow();
  });

  it("a GitHub app needs every source field", async () => {
    const { app } = await githubApp();
    await expect(
      prisma.application.update({ where: { id: app.id }, data: { githubBranch: null } }),
    ).rejects.toThrow();
  });
});

describe("uniqueness", () => {
  it("installations and webhook deliveries are unique by GitHub's id", async () => {
    const { user, installation } = await githubApp();
    await expect(
      prisma.githubInstallation.create({
        data: {
          githubInstallationId: installation.githubInstallationId,
          ownerId: user.id,
          accountLogin: "x",
          accountType: "User",
        },
      }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);

    const delivery = { deliveryId: "6f1c-replayed", event: "ping", outcome: "ignored" };
    await prisma.webhookDelivery.create({ data: delivery });
    await expect(prisma.webhookDelivery.create({ data: delivery })).rejects.toMatchObject(
      UNIQUE_VIOLATION,
    );
  });

  it("one build per app, run, and attempt; a re-run attempt is a new build", async () => {
    const { app } = await githubApp();
    const run = { githubRunId: githubId(), runAttempt: 1 };
    await createBuild(prisma, app.id, run);
    await expect(createBuild(prisma, app.id, run)).rejects.toMatchObject(UNIQUE_VIOLATION);
    await expect(createBuild(prisma, app.id, { ...run, runAttempt: 2 })).resolves.toBeDefined();
  });

  it("two apps on the same repo each get their own build of a run", async () => {
    const { project, installation, app } = await githubApp();
    const other = await createGithubApplication(prisma, project.id, installation.id);
    const githubRunId = githubId();
    await createBuild(prisma, app.id, { githubRunId });
    await expect(createBuild(prisma, other.id, { githubRunId })).resolves.toBeDefined();
  });
});

describe("delete rules", () => {
  it("an installation used by an app can't be deleted", async () => {
    const { installation } = await githubApp();
    await expect(
      prisma.githubInstallation.delete({ where: { id: installation.id } }),
    ).rejects.toThrow();
  });

  it("deleting an app removes its builds and their jobs", async () => {
    const { app } = await githubApp();
    const build = await createBuild(prisma, app.id);
    await prisma.job.create({ data: { kind: "DEPLOY_BUILD", buildId: build.id } });

    await prisma.application.delete({ where: { id: app.id } });
    expect(await prisma.build.count()).toBe(0);
    expect(await prisma.job.count()).toBe(0);
  });
});

describe("deployments from builds (CHECK constraints)", () => {
  it("a GITHUB_BUILD deployment must record its commit", async () => {
    const { user, app } = await githubApp();
    const base = {
      applicationId: app.id,
      requestedById: user.id,
      image: `${app.imageReference}@sha256:${"b".repeat(64)}`,
      containerPort: 8080,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      trigger: "GITHUB_BUILD" as const,
    };
    await expect(prisma.deployment.create({ data: base })).rejects.toThrow();
    await expect(
      prisma.deployment.create({ data: { ...base, commitSha: "c".repeat(40) } }),
    ).resolves.toMatchObject({ trigger: "GITHUB_BUILD" });
  });

  it("a DEPLOY_BUILD job needs a build and no deployment; other kinds no build", async () => {
    const { user, app } = await githubApp();
    const build = await createBuild(prisma, app.id);
    const deployment = await queueDeployment(prisma, app.id, user.id);

    await expect(prisma.job.create({ data: { kind: "DEPLOY_BUILD" } })).rejects.toThrow();
    await expect(
      prisma.job.create({
        data: { kind: "DEPLOY_BUILD", buildId: build.id, deploymentId: deployment.id },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.job.update({ where: { id: deployment.job?.id ?? "" }, data: { buildId: build.id } }),
    ).rejects.toThrow();
    await expect(
      prisma.job.create({ data: { kind: "DEPLOY_BUILD", buildId: build.id } }),
    ).resolves.toMatchObject({ kind: "DEPLOY_BUILD", deploymentId: null });
  });

  it("a build links to at most one deployment, and keeps its row if that goes", async () => {
    const { user, app } = await githubApp();
    const deployment = await queueDeployment(prisma, app.id, user.id);
    const build = await createBuild(prisma, app.id);
    await prisma.build.update({ where: { id: build.id }, data: { deploymentId: deployment.id } });
    const second = await createBuild(prisma, app.id);
    await expect(
      prisma.build.update({ where: { id: second.id }, data: { deploymentId: deployment.id } }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);

    await prisma.deployment.delete({ where: { id: deployment.id } });
    expect(await prisma.build.findUniqueOrThrow({ where: { id: build.id } })).toMatchObject({
      deploymentId: null,
    });
  });
});
