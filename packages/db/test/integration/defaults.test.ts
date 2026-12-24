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

describe("column defaults", () => {
  it("new users are active DEVELOPERs with UUIDv7 ids", async () => {
    const user = await createUser(prisma);
    expect(user).toMatchObject({ role: "DEVELOPER", disabledAt: null, displayName: null });
    expect(user.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
  });

  it("new applications are NOT_DEPLOYED with one replica", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    expect(app).toMatchObject({ status: "NOT_DEPLOYED", replicas: 1, healthCheckPath: null });
  });

  it("a new project is ACTIVE", async () => {
    const user = await createUser(prisma);
    expect((await createProject(prisma, user.id)).status).toBe("ACTIVE");
  });

  it("a queued deployment starts QUEUED with a PENDING job ready to claim now", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    const app = await createApplication(prisma, project.id);
    const before = Date.now();
    const deployment = await queueDeployment(prisma, app.id, user.id);

    expect(deployment).toMatchObject({ status: "QUEUED", errorCode: null, startedAt: null });
    expect(deployment.job).toMatchObject({
      kind: "DEPLOY",
      status: "PENDING",
      attemptCount: 0,
      maxAttempts: 5,
      lockedUntil: null,
    });
    expect(deployment.job?.nextAttemptAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(deployment.job?.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });
});
