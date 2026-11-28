import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { recordAuditEvent } from "../../src/audit/record-audit-event.js";
import { createProject, createUser } from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe("recordAuditEvent", () => {
  it("stores the event with its actor and metadata", async () => {
    const user = await createUser(prisma);
    await recordAuditEvent(prisma, {
      action: "project.created",
      actorId: user.id,
      projectId: "0190a000-0000-7000-8000-0000000000b1",
      metadata: { slug: "shop" },
    });

    expect(await prisma.auditEvent.findMany()).toMatchObject([
      {
        action: "project.created",
        actorId: user.id,
        metadata: { slug: "shop" },
        applicationId: null,
      },
    ]);
  });

  it("is rolled back with the transaction it belongs to", async () => {
    const user = await createUser(prisma);
    await expect(
      prisma.$transaction(async (tx) => {
        await recordAuditEvent(tx, { action: "project.created", actorId: user.id });
        throw new Error("change failed");
      }),
    ).rejects.toThrow("change failed");
    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it("keeps events after the project they describe is deleted", async () => {
    const user = await createUser(prisma);
    const project = await createProject(prisma, user.id);
    await recordAuditEvent(prisma, { action: "project.deleted", projectId: project.id });

    await prisma.project.delete({ where: { id: project.id } });
    expect(await prisma.auditEvent.count({ where: { projectId: project.id } })).toBe(1);
  });
});
