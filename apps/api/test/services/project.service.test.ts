import { describe, expect, it } from "vitest";
import { NotFoundError } from "../../src/errors/not-found.error.js";
import { ValidationError } from "../../src/errors/validation.error.js";
import { createProjectService } from "../../src/services/project.service.js";
import { fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeProject } from "../helpers/fixtures.js";

const FIXED_ID = "0190b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b";

describe("ProjectService", () => {
  it("derives the slug from the name and the namespace from the new ID", async () => {
    const { repo } = fakeProjectRepository();
    const service = createProjectService({ projects: repo, newId: () => FIXED_ID });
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
    const project = await createProjectService({ projects: repo }).create(ALICE, {
      name: "x",
      slug: "custom",
    });
    expect(project.slug).toBe("custom");
  });

  it("generates UUIDv7 ids by default", async () => {
    const { repo } = fakeProjectRepository();
    const project = await createProjectService({ projects: repo }).create(ALICE, { name: "x" });
    expect(project.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("asks for a slug when none can be derived", async () => {
    const { repo } = fakeProjectRepository();
    await expect(
      createProjectService({ projects: repo }).create(ALICE, { name: "!!!" }),
    ).rejects.toThrow(ValidationError);
  });

  it("hides other users' projects as not found", async () => {
    const project = makeProject({ ownerId: ALICE.id });
    const { repo } = fakeProjectRepository([project]);
    const service = createProjectService({ projects: repo });
    await expect(service.get(ALICE, project.id)).resolves.toEqual(project);
    await expect(service.get(BOB, project.id)).rejects.toThrow(NotFoundError);
    await expect(service.list(BOB)).resolves.toEqual([]);
  });
});
