import { describe, expect, it } from "vitest";
import { useIntegrationApp } from "../helpers/integration-app.js";
import { createUserRepository } from "../../src/repositories/user.repository.js";
import { fakeOAuth } from "../helpers/fake-oauth.js";

const oauth = fakeOAuth();
oauth.addPublicUser({ id: 3003n, login: "New-Person", name: "New Person" });

describe("users and invites API", () => {
  const ctx = useIntegrationApp({ githubUsers: oauth.client });

  async function setup() {
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    const dev = await ctx.createUser("dev@example.test");
    return { admin, dev, asAdmin: ctx.as(admin), asDev: ctx.as(dev) };
  }

  it("is for admins only", async () => {
    const { asDev, admin } = await setup();
    for (const req of [
      { method: "GET" as const, url: "/api/v1/users" },
      {
        method: "PATCH" as const,
        url: `/api/v1/users/${admin.id}`,
        payload: { role: "DEVELOPER" },
      },
      { method: "GET" as const, url: "/api/v1/invites" },
      { method: "POST" as const, url: "/api/v1/invites", payload: { githubLogin: "new-person" } },
    ]) {
      const res = await asDev(req);
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe("ADMIN_ONLY");
    }
  });

  it("lists users", async () => {
    const { asAdmin, dev } = await setup();
    await ctx.prisma.identity.create({
      data: { userId: dev.id, provider: "GITHUB", providerUserId: "42", providerLogin: "devgh" },
    });
    const res = await asAdmin({ method: "GET", url: "/api/v1/users" });
    expect(res.json().items).toEqual([
      expect.objectContaining({
        email: "admin@example.test",
        role: "ADMIN",
        githubLogin: null,
        disabled: false,
      }),
      expect.objectContaining({
        id: dev.id,
        role: "DEVELOPER",
        githubLogin: "devgh",
        lastSignInAt: null,
      }),
    ]);
  });

  it("changes roles, audited, and protects the last admin and the caller", async () => {
    const { admin, dev, asAdmin } = await setup();
    const promote = await asAdmin({
      method: "PATCH",
      url: `/api/v1/users/${dev.id}`,
      payload: { role: "ADMIN" },
    });
    expect(promote.json()).toMatchObject({ role: "ADMIN" });
    const [event] = await ctx.prisma.auditEvent.findMany({
      where: { action: "user.role_changed" },
    });
    expect(event).toMatchObject({
      actorId: admin.id,
      metadata: { userId: dev.id, from: "DEVELOPER", to: "ADMIN" },
    });

    const self = await asAdmin({
      method: "PATCH",
      url: `/api/v1/users/${admin.id}`,
      payload: { disabled: true },
    });
    expect(self.json().error.code).toBe("CANNOT_CHANGE_SELF");

    // The promoted user demotes the original admin; two admins existed, so that's allowed.
    const demote = await ctx.as(dev)({
      method: "PATCH",
      url: `/api/v1/users/${admin.id}`,
      payload: { role: "DEVELOPER" },
    });
    expect(demote.json()).toMatchObject({ role: "DEVELOPER" });
  });

  it("never leaves MiniPaaS without an active admin", async () => {
    const { admin, dev } = await setup();
    // The API's self rule already stops the only admin; the repository guards every path.
    const users = createUserRepository(ctx.prisma);
    for (const change of [
      () => users.changeRole(admin.id, "DEVELOPER", dev.id),
      () => users.setDisabled(admin.id, true, dev.id, new Date()),
    ]) {
      await expect(change()).rejects.toMatchObject({ code: "LAST_ADMIN", statusCode: 409 });
    }
    // A disabled admin doesn't count as active.
    const other = await ctx.createUser("other@example.test", "ADMIN");
    await users.setDisabled(other.id, true, admin.id, new Date());
    await expect(users.changeRole(admin.id, "DEVELOPER", dev.id)).rejects.toMatchObject({
      code: "LAST_ADMIN",
    });
  });

  it("disables and re-enables a user, deleting their sessions", async () => {
    const { dev, asAdmin } = await setup();
    await ctx.prisma.session.create({
      data: {
        userId: dev.id,
        tokenHash: new Uint8Array(32).fill(7),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const off = await asAdmin({
      method: "PATCH",
      url: `/api/v1/users/${dev.id}`,
      payload: { disabled: true },
    });
    expect(off.json()).toMatchObject({ disabled: true });
    expect(await ctx.prisma.session.count()).toBe(0);
    const on = await asAdmin({
      method: "PATCH",
      url: `/api/v1/users/${dev.id}`,
      payload: { disabled: false },
    });
    expect(on.json()).toMatchObject({ disabled: false });
    const actions = (await ctx.prisma.auditEvent.findMany({ orderBy: { createdAt: "asc" } })).map(
      (e) => e.action,
    );
    expect(actions).toEqual(["user.disabled", "user.enabled"]);
  });

  it("validates updates and answers 404 for unknown users", async () => {
    const { asAdmin, dev } = await setup();
    expect(
      (await asAdmin({ method: "PATCH", url: `/api/v1/users/${dev.id}`, payload: {} })).statusCode,
    ).toBe(400);
    expect(
      (
        await asAdmin({
          method: "PATCH",
          url: `/api/v1/users/${dev.id}`,
          payload: { role: "ROOT" },
        })
      ).statusCode,
    ).toBe(400);
    const missing = await asAdmin({
      method: "PATCH",
      url: "/api/v1/users/0190a000-0000-7000-8000-000000000999",
      payload: { role: "ADMIN" },
    });
    expect(missing.statusCode).toBe(404);
  });

  it("invites by GitHub login, storing GitHub's user id", async () => {
    const { admin, asAdmin } = await setup();
    const res = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "new-person", role: "ADMIN" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      githubLogin: "new-person",
      role: "ADMIN",
      invitedBy: { id: admin.id },
    });
    const row = await ctx.prisma.invite.findFirstOrThrow();
    expect(row).toMatchObject({
      provider: "GITHUB",
      providerUserId: "3003",
      providerLogin: "new-person",
    });
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(7 * 24 * 60 * 60_000);

    const list = await asAdmin({ method: "GET", url: "/api/v1/invites" });
    expect(list.json().items).toHaveLength(1);
    const again = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "NEW-PERSON" },
    });
    expect(again.json().error.code).toBe("INVITE_EXISTS");
    expect(await ctx.prisma.auditEvent.count({ where: { action: "user.invited" } })).toBe(1);
  });

  it("refuses unknown GitHub users, bad logins, and existing users", async () => {
    const { asAdmin, dev } = await setup();
    const unknown = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "nobody-here" },
    });
    expect(unknown.json().error.code).toBe("GITHUB_USER_NOT_FOUND");
    const bad = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "../x" },
    });
    expect(bad.statusCode).toBe(400);

    await ctx.prisma.identity.create({
      data: {
        userId: dev.id,
        provider: "GITHUB",
        providerUserId: "3003",
        providerLogin: "new-person",
      },
    });
    const existing = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "new-person" },
    });
    expect(existing.statusCode).toBe(409);
    expect(existing.json().error.code).toBe("ALREADY_A_USER");
  });

  it("revokes invites", async () => {
    const { asAdmin } = await setup();
    const created = await asAdmin({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "new-person" },
    });
    const url = `/api/v1/invites/${created.json().id}`;
    expect((await asAdmin({ method: "DELETE", url })).statusCode).toBe(204);
    expect((await asAdmin({ method: "DELETE", url })).statusCode).toBe(404);
    expect(await ctx.prisma.auditEvent.count({ where: { action: "user.invite_revoked" } })).toBe(1);
  });
});

describe("invites without GitHub sign-in", () => {
  const ctx = useIntegrationApp();

  it("answers 503", async () => {
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    const res = await ctx.as(admin)({
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "someone" },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe("SIGN_IN_NOT_CONFIGURED");
  });
});
