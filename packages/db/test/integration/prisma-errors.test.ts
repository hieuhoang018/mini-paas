import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { uniqueViolationConstraint } from "../../src/errors/prisma-errors.js";
import { createProject, createUser } from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe("uniqueViolationConstraint", () => {
  it("returns the violated index name", async () => {
    const user = await createUser(prisma);
    await createProject(prisma, user.id, "dup");
    const err = await createProject(prisma, user.id, "dup").catch((e: unknown) => e);
    expect(uniqueViolationConstraint(err)).toBe("projects_owner_id_slug_key");
  });

  it("returns undefined for other errors", () => {
    expect(uniqueViolationConstraint(new Error("nope"))).toBeUndefined();
  });
});
