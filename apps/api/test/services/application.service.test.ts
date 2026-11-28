import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { createApplicationService } from "../../src/services/application.service.js";
import {
  fakeApplicationRepository,
  fakeDeletionRepository,
  fakeProjectRepository,
} from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeApplication, makeProject } from "../helpers/fixtures.js";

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
    appDomain: "localhost",
    appPublicPort: 8080,
  });
  return { service, project, app, created: applications.created, deletions: deletions.requests };
}

describe("ApplicationService", () => {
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
