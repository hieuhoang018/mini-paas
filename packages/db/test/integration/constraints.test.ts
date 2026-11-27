import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createApplication,
  createProject,
  createUser,
  queueDeployment,
} from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

/** Prisma error code for a unique-constraint violation. */
const UNIQUE_VIOLATION = { code: "P2002" };

describe("uniqueness", () => {
  it("project slugs are unique per owner, not globally", async () => {
    const alice = await createUser(prisma);
    const bob = await createUser(prisma);
    await createProject(prisma, alice.id, "shop");
    await expect(createProject(prisma, alice.id, "shop")).rejects.toMatchObject(UNIQUE_VIOLATION);
    await expect(createProject(prisma, bob.id, "shop")).resolves.toBeDefined();
  });

  it("namespace names are unique across all projects", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    await expect(
      prisma.project.create({
        data: { ownerId: user.id, name: "x", slug: "x", namespaceName: project.namespaceName },
      }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("app slugs are unique per project", async () => {
    const user = await createUser(prisma);
    const p1 = await createProject(prisma, user.id);
    const p2 = await createProject(prisma, user.id);
    await createApplication(prisma, p1.id, { slug: "web", hostname: "web-1.localhost" });
    await expect(
      createApplication(prisma, p1.id, { slug: "web", hostname: "web-2.localhost" }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
    await expect(
      createApplication(prisma, p2.id, { slug: "web", hostname: "web-3.localhost" }),
    ).resolves.toBeDefined();
  });

  it("hostnames are unique across all projects", async () => {
    const user = await createUser(prisma);
    const p1 = await createProject(prisma, user.id);
    const p2 = await createProject(prisma, user.id);
    await createApplication(prisma, p1.id, { hostname: "taken.localhost" });
    await expect(
      createApplication(prisma, p2.id, { hostname: "taken.localhost" }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("a deployment has at most one job", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    const deployment = await queueDeployment(prisma, app.id, user.id);
    await expect(
      prisma.deploymentJob.create({ data: { deploymentId: deployment.id } }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });
});

describe("delete rules", () => {
  it("a project with applications cannot be deleted", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    await createApplication(prisma, project.id);
    await expect(prisma.project.delete({ where: { id: project.id } })).rejects.toThrow();
  });

  it("a user who owns projects cannot be deleted", async () => {
    const user = await createUser(prisma);
    await createProject(prisma, user.id);
    await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toThrow();
  });

  it("deleting an application removes its deployments and jobs", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    await queueDeployment(prisma, app.id, user.id);
    await queueDeployment(prisma, app.id, user.id);

    await prisma.application.delete({ where: { id: app.id } });
    expect(await prisma.deployment.count()).toBe(0);
    expect(await prisma.deploymentJob.count()).toBe(0);
  });
});
