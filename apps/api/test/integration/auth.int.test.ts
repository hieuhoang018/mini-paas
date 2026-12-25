import { createHash, randomUUID } from "node:crypto";
import { createPrismaClient, type PrismaClient } from "@minipaas/db";
import { resetDatabase, testDatabaseUrl } from "@minipaas/db/testing";
import type { GithubUserProfile } from "@minipaas/github";
import type { InjectOptions, LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { SESSION_IDLE_MS } from "../../src/constants/auth.js";
import { createAuth, createServices } from "../../src/dependencies.js";
import { fakeOAuth } from "../helpers/fake-oauth.js";

const DASHBOARD = "http://localhost:3000";
const DAY_MS = 24 * 60 * 60_000;

const prisma: PrismaClient = createPrismaClient({ connectionString: testDatabaseUrl() });
const oauth = fakeOAuth();
let clockOffsetMs = 0;
const now = () => new Date(Date.now() + clockOffsetMs);

const { auth, resolveUser } = createAuth(
  prisma,
  {
    mode: "github",
    dashboardOrigin: DASHBOARD,
    secureCookies: false,
    clientId: "Iv23test",
    clientSecret: "test-secret",
    bootstrapAdminLogin: "octo-admin",
    webUrl: "https://github.test",
    apiUrl: "https://api.github.test",
  },
  { oauth: oauth.client, now },
);
const app = buildApp({
  api: {
    services: createServices(
      prisma,
      { appDomain: "localhost", appPublicPort: 8080, registryUrl: "https://ghcr.io" },
      undefined,
      null,
      oauth.client,
    ),
    resolveUser,
    auth,
  },
});

beforeEach(async () => {
  clockOffsetMs = 0;
  await resetDatabase(prisma);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const ADMIN: GithubUserProfile = { id: 1001n, login: "Octo-Admin", name: "Octo Admin" };
const DEV: GithubUserProfile = { id: 2002n, login: "dev-person", name: null };

function setCookies(res: LightMyRequestResponse): string[] {
  const header = res.headers["set-cookie"];
  return header === undefined ? [] : Array.isArray(header) ? header : [header];
}
const cookie = (res: LightMyRequestResponse, name: string) =>
  setCookies(res).find((c) => c.startsWith(`${name}=`));
const cookieValue = (res: LightMyRequestResponse, name: string) =>
  cookie(res, name)
    ?.split(";")[0]
    ?.slice(name.length + 1);

let ipCounter = 0;
/** Each sign-in from its own address, so the per-address rate limit doesn't interfere. */
async function signIn(
  profile: GithubUserProfile | "fail",
  options: { tamperState?: boolean } = {},
) {
  const code = randomUUID();
  oauth.willSignIn(code, profile);
  const remoteAddress = `10.1.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;
  const start = await app.inject({
    method: "GET",
    url: "/api/v1/auth/github/start",
    remoteAddress,
  });
  const state = new URL(start.headers.location as string).searchParams.get("state")!;
  const callback = await app.inject({
    method: "GET",
    url: `/api/v1/auth/github/callback?code=${code}&state=${options.tamperState ? `x${state}` : state}`,
    headers: { cookie: `mp_oauth=${cookieValue(start, "mp_oauth")}` },
    remoteAddress,
  });
  return { start, callback, session: cookieValue(callback, "mp_session") };
}

const withSession = (session: string | undefined, opts: InjectOptions) =>
  app.inject({
    ...opts,
    headers: { origin: DASHBOARD, ...opts.headers, cookie: `mp_session=${session}` },
  });

const me = (session: string | undefined) =>
  withSession(session, { method: "GET", url: "/api/v1/me" });

describe("GitHub sign-in", () => {
  it("starts with state, an S256 challenge, and a short-lived HttpOnly cookie", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/auth/github/start" });
    expect(res.statusCode).toBe(302);
    const params = new URL(res.headers.location as string).searchParams;
    expect(params.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(params.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(params.get("redirect_uri")).toBe(`${DASHBOARD}/api/v1/auth/github/callback`);
    const set = cookie(res, "mp_oauth")!;
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
    expect(set).toMatch(/Max-Age=(599|600)/);
    expect(set).not.toMatch(/Secure/);
    expect(set).not.toContain(params.get("state"));
  });

  it("makes the bootstrap login the first admin and starts a session", async () => {
    const { callback, session } = await signIn(ADMIN);
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe(`${DASHBOARD}/`);
    expect(cookie(callback, "mp_session")).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+/);
    expect(cookie(callback, "mp_oauth")).toMatch(/Max-Age=0/);

    const res = await me(session);
    expect(res.json()).toMatchObject({
      name: "Octo Admin",
      email: null,
      role: "ADMIN",
      githubLogin: "octo-admin",
      authMode: "github",
    });

    // Only the hash is stored; the user token was exchanged once and revoked.
    const [row] = await prisma.session.findMany();
    expect(Buffer.from(row!.tokenHash)).toEqual(createHash("sha256").update(session!).digest());
    expect(oauth.revoked).toContain(`token-for-${oauth.exchanged.at(-1)?.code}`);
    expect(oauth.exchanged.at(-1)?.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const identity = await prisma.identity.findFirstOrThrow();
    expect(identity).toMatchObject({
      provider: "GITHUB",
      providerUserId: "1001",
      providerLogin: "octo-admin",
    });
    const events = await prisma.auditEvent.findMany({ where: { action: "auth.signed_in" } });
    expect(events[0]?.metadata).toEqual({
      provider: "GITHUB",
      login: "octo-admin",
      via: "bootstrap",
    });
  });

  it("ignores the bootstrap login once an active admin exists", async () => {
    await signIn(ADMIN);
    // Someone else later holds that login (renamed/reused account): different GitHub id.
    const { callback } = await signIn({ id: 9999n, login: "octo-admin", name: null });
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=not_invited`);
    expect(await prisma.user.count()).toBe(1);
  });

  it("refuses accounts without an invite, creating nothing", async () => {
    const { callback, session } = await signIn(DEV);
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=not_invited`);
    expect(session).toBeUndefined();
    expect(await prisma.user.count()).toBe(0);
    const [event] = await prisma.auditEvent.findMany({ where: { action: "auth.sign_in_refused" } });
    expect(event).toMatchObject({
      actorId: null,
      metadata: {
        provider: "GITHUB",
        login: "dev-person",
        providerUserId: "2002",
        reason: "not_invited",
      },
    });
  });

  it("signs in an invited account with the invited role, then uses the invite up", async () => {
    const { session: adminSession } = await signIn(ADMIN);
    oauth.addPublicUser(DEV);
    const invite = await withSession(adminSession, {
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "Dev-Person" },
    });
    expect(invite.statusCode).toBe(201);
    expect(invite.json()).toMatchObject({
      githubLogin: "dev-person",
      role: "DEVELOPER",
      invitedBy: { name: "Octo Admin" },
    });

    const { session } = await signIn(DEV);
    // No GitHub display name: the login is shown.
    expect((await me(session)).json()).toMatchObject({ name: "dev-person", role: "DEVELOPER" });
    expect(await prisma.invite.count()).toBe(0);

    // The same account signs in again through its identity, even after a rename.
    const again = await signIn({ ...DEV, login: "Renamed-Dev" });
    expect((await me(again.session)).statusCode).toBe(200);
    expect(
      (await prisma.identity.findFirstOrThrow({ where: { providerUserId: "2002" } })).providerLogin,
    ).toBe("renamed-dev");
  });

  it("refuses an expired invite", async () => {
    const { session: adminSession } = await signIn(ADMIN);
    oauth.addPublicUser(DEV);
    await withSession(adminSession, {
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "dev-person" },
    });
    clockOffsetMs = 8 * DAY_MS;
    const { callback } = await signIn(DEV);
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=not_invited`);
  });

  it("refuses a callback whose state doesn't match, without calling GitHub", async () => {
    const before = oauth.exchanged.length;
    const { callback } = await signIn(ADMIN, { tamperState: true });
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=expired`);
    expect(oauth.exchanged.length).toBe(before);

    const noCookie = await app.inject({
      method: "GET",
      url: "/api/v1/auth/github/callback?code=a&state=b",
    });
    expect(noCookie.headers.location).toBe(`${DASHBOARD}/sign-in?error=expired`);
  });

  it("reports a cancelled authorization and a GitHub failure", async () => {
    const cancelled = await app.inject({
      method: "GET",
      url: "/api/v1/auth/github/callback?error=access_denied",
    });
    expect(cancelled.headers.location).toBe(`${DASHBOARD}/sign-in?error=cancelled`);
    const { callback } = await signIn("fail");
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=github`);
  });

  it("rate-limits sign-in per client address", async () => {
    const attempt = () =>
      app.inject({ method: "GET", url: "/api/v1/auth/github/start", remoteAddress: "10.9.9.9" });
    for (let i = 0; i < 20; i += 1)
      expect((await attempt()).headers.location).toContain("github.test");
    expect((await attempt()).headers.location).toBe(`${DASHBOARD}/sign-in?error=rate_limited`);
  });
});

describe("sessions", () => {
  it("answers 401 without a valid session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/v1/me" })).json()).toEqual({
      error: { code: "UNAUTHORIZED", message: "Sign in to continue" },
    });
    expect((await me("not-a-token")).statusCode).toBe(401);
    expect((await me("A".repeat(43))).statusCode).toBe(401);
  });

  it("signs out: deletes the session, clears the cookie, and audits", async () => {
    const { session } = await signIn(ADMIN);
    const res = await withSession(session, { method: "POST", url: "/api/v1/auth/sign-out" });
    expect(res.statusCode).toBe(204);
    expect(cookie(res, "mp_session")).toMatch(/Max-Age=0/);
    expect((await me(session)).statusCode).toBe(401);
    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.auditEvent.count({ where: { action: "auth.signed_out" } })).toBe(1);
  });

  it("expires idle sessions and deletes them", async () => {
    const { session } = await signIn(ADMIN);
    clockOffsetMs = SESSION_IDLE_MS + 60_000;
    expect((await me(session)).statusCode).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("keeps an active session alive and records when it was last seen", async () => {
    const { session } = await signIn(ADMIN);
    clockOffsetMs = 6 * DAY_MS;
    expect((await me(session)).statusCode).toBe(200);
    clockOffsetMs = 12 * DAY_MS; // 6 days after the last use: still within the idle limit.
    expect((await me(session)).statusCode).toBe(200);
  });

  it("ends the absolute lifetime after 30 days, however active", async () => {
    const { session } = await signIn(ADMIN);
    for (const day of [6, 12, 18, 24]) {
      clockOffsetMs = day * DAY_MS;
      expect((await me(session)).statusCode).toBe(200);
    }
    clockOffsetMs = 30 * DAY_MS + 60_000;
    expect((await me(session)).statusCode).toBe(401);
  });

  it("disabling a user ends their sessions and blocks sign-in", async () => {
    const { session: adminSession } = await signIn(ADMIN);
    oauth.addPublicUser(DEV);
    await withSession(adminSession, {
      method: "POST",
      url: "/api/v1/invites",
      payload: { githubLogin: "dev-person" },
    });
    const { session } = await signIn(DEV);
    const dev = await prisma.identity.findFirstOrThrow({ where: { providerUserId: "2002" } });

    const res = await withSession(adminSession, {
      method: "PATCH",
      url: `/api/v1/users/${dev.userId}`,
      payload: { disabled: true },
    });
    expect(res.json()).toMatchObject({ disabled: true, githubLogin: "dev-person" });
    expect((await me(session)).statusCode).toBe(401);
    const { callback } = await signIn(DEV);
    expect(callback.headers.location).toBe(`${DASHBOARD}/sign-in?error=disabled`);
  });
});

describe("Origin check (CSRF)", () => {
  it("refuses state-changing requests without the dashboard origin, before auth", async () => {
    const { session } = await signIn(ADMIN);
    const create = (origin?: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/projects",
        headers: { cookie: `mp_session=${session}`, ...(origin ? { origin } : {}) },
        payload: { name: "Shop" },
      });
    for (const origin of [undefined, "https://evil.example", "http://127.0.0.1:3000"]) {
      const res = await create(origin);
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe("ORIGIN_REJECTED");
    }
    expect((await create(DASHBOARD)).statusCode).toBe(201);
    // Sign-out is covered too, and reads don't need an Origin.
    const signOut = await app.inject({
      method: "POST",
      url: "/api/v1/auth/sign-out",
      headers: { origin: "https://evil.example" },
    });
    expect(signOut.statusCode).toBe(403);
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/v1/me",
          headers: { cookie: `mp_session=${session}` },
        })
      ).statusCode,
    ).toBe(200);
  });
});
