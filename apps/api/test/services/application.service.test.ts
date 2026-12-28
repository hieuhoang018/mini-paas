import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { createApplicationService } from "../../src/services/application.service.js";
import {
  fakeApplicationRepository,
  fakeDeletionRepository,
  fakeProjectRepository,
} from "../helpers/fake-repositories.js";
import { ADMIN, ALICE, BOB, makeApplication, makeProject } from "../helpers/fixtures.js";

function setup() {
  const project = makeProject({ ownerId: ALICE.id });
  const app = makeApplication({ projectId: project.id });
  const projects = fakeProjectRepository([project]);
  const applications = fakeApplicationRepository([{ app, ownerId: ALICE.id }]);
  const deletions = fakeDeletionRepository();
  const service = createApplicationService({
    projects: projects.repo,
    applications: applications.repo,
    deletions: deletions.repo,
    maxAppsPerProject: 10,
    appDomain: "localhost",
    appPublicPort: 8080,
  });
  return {
    service,
    project,
    app,
    created: applications.created,
    maxApps: applications.maxApps,
    deletions: deletions.requests,
  };
}

describe("ApplicationService", () => {
  it("lets admins view and delete, but not add apps to, someone else's project", async () => {
    const { service, project, app, created, deletions } = setup();
    expect((await service.get(ADMIN, app.id)).ownerId).toBe(ALICE.id);
    await expect(
      service.create(ADMIN, project.id, { name: "X", image: "nginx", containerPort: 80 }),
    ).rejects.toMatchObject({ code: "NOT_OWNER", statusCode: 403 });
    expect(created).toHaveLength(0);
    await service.delete(ADMIN, app.id, app.slug);
    expect(deletions).toHaveLength(1);
  });

  it("creates an app with a generated hostname and default resources", async () => {
    const { service, project, created } = setup();
    await service.create(ALICE, project.id, {
      name: "Blog API",
      image: "ghcr.io/me/blog:1",
      containerPort: 3000,
    });
    expect(created[0]).toMatchObject({
      slug: "blog-api",
      hostname: "blog-api.localhost",
      imageReference: "ghcr.io/me/blog:1",
      containerPort: 3000,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      healthCheckPath: null,
    });
  });

  it("passes the apps-per-project limit to the repository", async () => {
    const { service, project, maxApps } = setup();
    await service.create(ALICE, project.id, { name: "X", image: "nginx", containerPort: 80 });
    expect(maxApps).toEqual([10]);
  });

  it("keeps explicit resources and health path", async () => {
    const { service, project, created } = setup();
    await service.create(ALICE, project.id, {
      name: "x",
      slug: "worker",
      image: "nginx",
      containerPort: 80,
      resources: { cpuMillicores: 250 },
      healthCheckPath: "/healthz",
    });
    expect(created[0]).toMatchObject({
      cpuMillicores: 250,
      memoryMiB: 128,
      healthCheckPath: "/healthz",
    });
  });

  it("refuses to create apps in someone else's project", async () => {
    const { service, project, created } = setup();
    await expect(
      service.create(BOB, project.id, { name: "x", image: "nginx", containerPort: 80 }),
    ).rejects.toThrow(NotFoundError);
    expect(created).toHaveLength(0);
  });

  it("hides other users' apps as not found", async () => {
    const { service, app, project } = setup();
    await expect(service.get(BOB, app.id)).rejects.toThrow(NotFoundError);
    await expect(service.list(BOB, project.id)).rejects.toThrow(NotFoundError);
  });

  it("builds the public URL from the hostname and ingress port", () => {
    expect(setup().service.publicUrl({ hostname: "web.localhost" })).toBe(
      "http://web.localhost:8080",
    );
  });

  describe("delete", () => {
    it("queues deletion when confirm matches the app slug", async () => {
      const { service, app, deletions } = setup();
      await service.delete(ALICE, app.id, app.slug);
      expect(deletions).toEqual([{ kind: "application", id: app.id, requestedById: ALICE.id }]);
    });

    it("rejects a mismatched confirm without queueing anything", async () => {
      const { service, app, deletions } = setup();
      await expect(service.delete(ALICE, app.id, "nope")).rejects.toMatchObject({
        code: "CONFIRMATION_MISMATCH",
      });
      expect(deletions).toEqual([]);
    });

    it("returns 404 for another user's app", async () => {
      const { service, app } = setup();
      await expect(service.delete(BOB, app.id, app.slug)).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});

describe("ApplicationService with a GitHub source", () => {
  const source = {
    sourceType: "GITHUB" as const,
    installationId: "0190a000-0000-7000-8000-0000000000f1",
    githubRepoId: 812_345_678n,
    githubRepoFullName: "octo/hello",
    githubBranch: "main",
    githubWorkflowPath: ".github/workflows/minipaas.yml",
  };
  const body = {
    name: "Hello",
    containerPort: 3000,
    github: { installationId: source.installationId, repositoryId: 812_345_678n },
  };

  function withGithub(github?: Parameters<typeof createApplicationService>[0]["github"]) {
    const project = makeProject({ ownerId: ALICE.id });
    const applications = fakeApplicationRepository();
    const service = createApplicationService({
      projects: fakeProjectRepository([project]).repo,
      applications: applications.repo,
      deletions: fakeDeletionRepository().repo,
      maxAppsPerProject: 10,
      appDomain: "localhost",
      appPublicPort: 8080,
      ...(github ? { github } : {}),
    });
    return { service, project, created: applications.created };
  }

  it("stores the resolved source and the repository builds push to as its image", async () => {
    const calls: unknown[] = [];
    const { service, project } = withGithub({
      async resolveSource(user, input) {
        calls.push([user.id, input]);
        return { source, imageRepository: "ghcr.io/octo/hello" };
      },
    });
    const app = await service.create(ALICE, project.id, body);
    expect(app).toMatchObject({
      ...source,
      imageReference: "ghcr.io/octo/hello",
      hostname: "hello.localhost",
    });
    expect(calls).toEqual([[ALICE.id, body.github]]);
  });

  it("answers 503 when GitHub isn't available", async () => {
    const { service, project, created } = withGithub();
    await expect(service.create(ALICE, project.id, body)).rejects.toMatchObject({
      statusCode: 503,
      code: "GITHUB_NOT_CONFIGURED",
    });
    expect(created).toEqual([]);
  });

  it("checks the project before asking GitHub", async () => {
    let asked = false;
    const { service, project } = withGithub({
      async resolveSource() {
        asked = true;
        return { source, imageRepository: "ghcr.io/octo/hello" };
      },
    });
    await expect(service.create(BOB, project.id, body)).rejects.toBeInstanceOf(NotFoundError);
    expect(asked).toBe(false);
  });
});
