import { describe, expect, it } from "vitest";
import { DEFAULT_PLATFORM_LIMITS } from "../../src/constants/limits.js";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { ValidationError } from "../../src/errors/validation.error.js";
import { createProjectService } from "../../src/services/project.service.js";
import { fakeDeletionRepository, fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeProject } from "../helpers/fixtures.js";

const FIXED_ID = "0190b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b";
const deletions = fakeDeletionRepository().repo;
const limits = { ...DEFAULT_PLATFORM_LIMITS, projectsPerUser: 2 };

describe("ProjectService", () => {
  it("derives the slug from the name and the namespace from the new ID", async () => {
    const { repo } = fakeProjectRepository();
    const service = createProjectService({
      projects: repo,
      deletions,
      limits,
      newId: () => FIXED_ID,
    });
    const project = await service.create(ALICE, { name: "My Shop" });
    expect(project).toMatchObject({
      id: FIXED_ID,
      ownerId: ALICE.id,
      slug: "my-shop",
      namespaceName: "mp-0190b3c45d6e",
    });
  });

  it("uses an explicit slug when given", async () => {
    const { repo } = fakeProjectRepository();
    const project = await createProjectService({ projects: repo, deletions, limits }).create(
      ALICE,
      {
        name: "x",
        slug: "custom",
      },
    );
    expect(project.slug).toBe("custom");
  });

  it("generates UUIDv7 ids by default", async () => {
    const { repo } = fakeProjectRepository();
    const project = await createProjectService({ projects: repo, deletions, limits }).create(
      ALICE,
      {
        name: "x",
      },
    );
    expect(project.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("asks for a slug when none can be derived", async () => {
    const { repo } = fakeProjectRepository();
    await expect(
      createProjectService({ projects: repo, deletions, limits }).create(ALICE, { name: "!!!" }),
    ).rejects.toThrow(ValidationError);
  });

  it("hides other users' projects as not found", async () => {
    const project = makeProject({ ownerId: ALICE.id });
    const { repo } = fakeProjectRepository([project]);
    const service = createProjectService({ projects: repo, deletions, limits });
    await expect(service.get(ALICE, project.id)).resolves.toMatchObject(project);
    await expect(service.get(BOB, project.id)).rejects.toThrow(NotFoundError);
    await expect(service.list(BOB)).resolves.toEqual([]);
  });

  it("passes the projects-per-user limit to the repository", async () => {
    const { repo } = fakeProjectRepository([
      makeProject({ ownerId: ALICE.id, slug: "a" }),
      makeProject({ ownerId: ALICE.id, slug: "b" }),
    ]);
    const service = createProjectService({ projects: repo, deletions, limits });
    await expect(service.create(ALICE, { name: "c" })).rejects.toMatchObject({
      code: "PROJECT_LIMIT_REACHED",
    });
    await expect(service.create(BOB, { name: "c" })).resolves.toMatchObject({ slug: "c" });
  });

  it("reports quota usage against the configured limits, hidden from others", async () => {
    const project = makeProject({ ownerId: ALICE.id });
    const { repo } = fakeProjectRepository([project], {
      apps: 3,
      reserved: { cpuMillicores: 1200, memoryMiB: 768, pods: 2 },
    });
    const service = createProjectService({ projects: repo, deletions, limits });
    expect(await service.quota(ALICE, project.id)).toEqual({
      apps: { used: 3, limit: 10 },
      cpuMillicores: { used: 1200, limit: 4000 },
      memoryMiB: { used: 768, limit: 8192 },
      pods: { used: 2, limit: 20 },
    });
    await expect(service.quota(BOB, project.id)).rejects.toThrow(NotFoundError);
  });

  describe("delete", () => {
    function setupDelete() {
      const project = makeProject({ ownerId: ALICE.id, slug: "shop" });
      const deletion = fakeDeletionRepository();
      const service = createProjectService({
        projects: fakeProjectRepository([project]).repo,
        deletions: deletion.repo,
        limits,
      });
      return { service, project, requests: deletion.requests };
    }

    it("queues deletion when confirm matches the slug", async () => {
      const { service, project, requests } = setupDelete();
      await service.delete(ALICE, project.id, "shop");
      expect(requests).toEqual([{ kind: "project", id: project.id, requestedById: ALICE.id }]);
    });

    it("rejects a confirm that doesn't match, without queueing anything", async () => {
      const { service, project, requests } = setupDelete();
      await expect(service.delete(ALICE, project.id, "Shop")).rejects.toMatchObject({
        statusCode: 400,
        code: "CONFIRMATION_MISMATCH",
      });
      expect(requests).toEqual([]);
    });

    it("returns 404 for another user's project", async () => {
      const { service, project } = setupDelete();
      await expect(service.delete(BOB, project.id, "shop")).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
