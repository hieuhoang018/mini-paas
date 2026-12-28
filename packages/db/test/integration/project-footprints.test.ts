import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lockProjectFootprints } from "../../src/quota/project-footprints.js";
import { createApplication, createProject, createUser } from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

async function projectWithApps() {
  const user = await createUser(prisma);
  const project = await createProject(prisma, user.id);
  const app = (cpuMillicores: number, status: "NOT_DEPLOYED" | "RUNNING" | "FAILED" | "DELETING") =>
    createApplication(prisma, project.id).then((a) =>
      prisma.application.update({ where: { id: a.id }, data: { cpuMillicores, status } }),
    );
  return { project, app };
}

describe("lockProjectFootprints", () => {
  it("splits the project's apps into the target and the others that may have pods", async () => {
    const { project, app } = await projectWithApps();
    const target = await app(300, "RUNNING");
    await app(100, "FAILED");
    await app(200, "DELETING");
    await app(999, "NOT_DEPLOYED");

    const result = await prisma.$transaction((tx) => lockProjectFootprints(tx, target.id));
    expect(result?.projectId).toBe(project.id);
    expect(result?.current).toEqual({ cpuMillicores: 300, memoryMiB: 128, replicas: 1 });
    expect(result?.others.map((o) => o.cpuMillicores).sort()).toEqual([100, 200]);
  });

  it("has no current footprint for a never-deployed app", async () => {
    const { app } = await projectWithApps();
    const target = await app(300, "NOT_DEPLOYED");
    const result = await prisma.$transaction((tx) => lockProjectFootprints(tx, target.id));
    expect(result).toMatchObject({ current: null, others: [] });
  });

  it("is null for an unknown app", async () => {
    const result = await prisma.$transaction((tx) =>
      lockProjectFootprints(tx, "0190a000-0000-7000-8000-000000000000"),
    );
    expect(result).toBeNull();
  });
});
