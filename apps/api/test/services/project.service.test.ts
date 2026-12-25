import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { ValidationError } from "../../src/errors/validation.error.js";
import { createProjectService } from "../../src/services/project.service.js";
import { fakeDeletionRepository, fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeProject } from "../helpers/fixtures.js";

const FIXED_ID = "0190b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b";
const deletions = fakeDeletionRepository().repo;

describe("ProjectService", () => {
  it("derives the slug from the name and the namespace from the new ID", async () => {
    const { repo } = fakeProjectRepository();
    const service = createProjectService({ projects: repo, deletions, newId: () => FIXED_ID });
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
    const project = await createProjectService({ projects: repo, deletions }).create(ALICE, {
      name: "x",
      slug: "custom",
    });
    expect(project.slug).toBe("custom");
  });

  it("generates UUIDv7 ids by default", async () => {
    const { repo } = fakeProjectRepository();
    const project = await createProjectService({ projects: repo, deletions }).create(ALICE, {
      name: "x",
    });
    expect(project.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("asks for a slug when none can be derived", async () => {
    const { repo } = fakeProjectRepository();
    await expect(
      createProjectService({ projects: repo, deletions }).create(ALICE, { name: "!!!" }),
    ).rejects.toThrow(ValidationError);
  });

  it("hides other users' projects as not found", async () => {
    const project = makeProject({ ownerId: ALICE.id });
    const { repo } = fakeProjectRepository([project]);
    const service = createProjectService({ projects: repo, deletions });
    await expect(service.get(ALICE, project.id)).resolves.toMatchObject(project);
    await expect(service.get(BOB, project.id)).rejects.toThrow(NotFoundError);
    await expect(service.list(BOB)).resolves.toEqual([]);
  });

  describe("delete", () => {
    function setupDelete() {
      const project = makeProject({ ownerId: ALICE.id, slug: "shop" });
      const deletion = fakeDeletionRepository();
      const service = createProjectService({
        projects: fakeProjectRepository([project]).repo,
        deletions: deletion.repo,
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
