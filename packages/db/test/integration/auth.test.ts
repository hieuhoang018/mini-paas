import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createIdentity,
  createInvite,
  createSession,
  createUser,
  createUserWithoutEmail,
} from "../helpers/factories.js";
import { createTestClient, resetDatabase } from "../helpers/test-client.js";

const prisma = createTestClient();
beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

const UNIQUE_VIOLATION = { code: "P2002" };

describe("users", () => {
  it("can exist without an email, and several may lack one", async () => {
    const a = await createUserWithoutEmail(prisma);
    const b = await createUserWithoutEmail(prisma);
    expect(a.email).toBeNull();
    expect(b.email).toBeNull();
  });

  it("still keeps emails unique when set", async () => {
    await prisma.user.create({ data: { email: "same@example.test" } });
    await expect(
      prisma.user.create({ data: { email: "same@example.test" } }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("can't be deleted while an identity points at it", async () => {
    const user = await createUser(prisma);
    await createIdentity(prisma, user.id);
    await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toThrow();
  });
});

describe("identities", () => {
  it("are unique per provider account", async () => {
    const alice = await createUser(prisma);
    const bob = await createUser(prisma);
    await createIdentity(prisma, alice.id, { providerUserId: "583231" });
    await expect(
      createIdentity(prisma, bob.id, { providerUserId: "583231" }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("let one user have several identities", async () => {
    const user = await createUser(prisma);
    await createIdentity(prisma, user.id);
    await createIdentity(prisma, user.id);
    expect(await prisma.identity.count({ where: { userId: user.id } })).toBe(2);
  });

  it("allow the same login to move to another account id (rename and reuse)", async () => {
    const alice = await createUser(prisma);
    const bob = await createUser(prisma);
    await createIdentity(prisma, alice.id, { providerUserId: "1", providerLogin: "octo" });
    const reused = await createIdentity(prisma, bob.id, {
      providerUserId: "2",
      providerLogin: "octo",
    });
    expect(reused.userId).toBe(bob.id);
  });

  it.each(["Octo", ""])("reject login %j (must be lowercase, not empty)", async (login) => {
    const user = await createUser(prisma);
    await expect(createIdentity(prisma, user.id, { providerLogin: login })).rejects.toThrow();
  });
});

describe("sessions", () => {
  it("store a 32-byte token hash and default last_seen_at to now", async () => {
    const user = await createUser(prisma);
    const before = Date.now();
    const session = await createSession(prisma, user.id);
    expect(session.tokenHash).toHaveLength(32);
    expect(session.lastSeenAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("reject a token hash of the wrong length", async () => {
    const user = await createUser(prisma);
    await expect(
      createSession(prisma, user.id, { tokenHash: new Uint8Array(randomBytes(16)) }),
    ).rejects.toThrow();
  });

  it("reject a duplicate token hash", async () => {
    const user = await createUser(prisma);
    const tokenHash = new Uint8Array(randomBytes(32));
    await createSession(prisma, user.id, { tokenHash });
    await expect(createSession(prisma, user.id, { tokenHash })).rejects.toMatchObject(
      UNIQUE_VIOLATION,
    );
  });

  it("reject an expiry that isn't after creation", async () => {
    const user = await createUser(prisma);
    await expect(
      createSession(prisma, user.id, { expiresAt: new Date(Date.now() - 1000) }),
    ).rejects.toThrow();
  });

  it("go away with their user", async () => {
    const user = await createUser(prisma);
    await createSession(prisma, user.id);
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("invites", () => {
  it("default to DEVELOPER and are unique per provider account", async () => {
    const admin = await createUser(prisma);
    const invite = await createInvite(prisma, admin.id, { providerUserId: "42" });
    expect(invite.role).toBe("DEVELOPER");
    await expect(createInvite(prisma, admin.id, { providerUserId: "42" })).rejects.toMatchObject(
      UNIQUE_VIOLATION,
    );
  });

  it("reject a mixed-case login", async () => {
    const admin = await createUser(prisma);
    await expect(createInvite(prisma, admin.id, { providerLogin: "Octo" })).rejects.toThrow();
  });

  it("keep the inviting admin from being deleted", async () => {
    const admin = await createUser(prisma);
    await createInvite(prisma, admin.id);
    await expect(prisma.user.delete({ where: { id: admin.id } })).rejects.toThrow();
  });
});
