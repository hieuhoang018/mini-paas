import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ApiClient,
  type ApplicationView,
  type ProjectView,
  createApiClient,
} from "../helpers/api-client.js";
import { deleteProjectNamespace } from "../helpers/cluster.js";
import { E2E, apiBaseUrl } from "../helpers/e2e-env.js";
import { type FakeGithubOAuth, startFakeGithubOAuth } from "../helpers/fake-github-oauth.js";
import { signInWithGithub } from "../helpers/github-sign-in.js";
import { type Platform, startPlatform } from "../helpers/platform.js";
import { pollUntil } from "../helpers/poll.js";

const DASHBOARD_ORIGIN = `http://localhost:${E2E.webPort}`;
const ADMIN = { id: 91_001, login: "e2e-admin", name: "E2E Admin" };
const DEVELOPER = { id: 91_002, login: "e2e-dev", name: "E2E Developer" };
const STRANGER = { id: 91_003, login: "e2e-stranger", name: null };

/**
 * GitHub sign-in against a fake GitHub (ADR 0002), then what each account may reach: the
 * invite-only rule, the Origin check, developers isolated from each other's projects, admins
 * read-only in others' projects, disabling, and sign-out. Steps run in order.
 */
describe("sign-in and access (API with AUTH_MODE=github)", () => {
  const run = randomBytes(3).toString("hex");
  let github: FakeGithubOAuth;
  let platform: Platform;
  let admin: ApiClient;
  let developer: ApiClient;
  let developerId: string;
  const projects: ProjectView[] = [];
  let adminApp: ApplicationView;
  let developerApp: ApplicationView;

  /** A client that sends the session cookie and the dashboard's Origin, like the dashboard. */
  const client = (sessionCookie: string) =>
    createApiClient(apiBaseUrl(), { cookie: sessionCookie, origin: DASHBOARD_ORIGIN });

  beforeAll(async () => {
    github = await startFakeGithubOAuth([ADMIN, DEVELOPER, STRANGER]);
    platform = await startPlatform({
      apiEnv: {
        AUTH_MODE: "github",
        GITHUB_APP_CLIENT_ID: github.clientId,
        GITHUB_APP_CLIENT_SECRET: github.clientSecret,
        GITHUB_WEB_URL: github.url,
        GITHUB_API_URL: github.url,
        DASHBOARD_ORIGIN,
        BOOTSTRAP_ADMIN_GITHUB_LOGIN: ADMIN.login,
      },
    });
  });

  afterEach((context) => {
    if (context.task.result?.state === "fail") console.error(platform?.logs());
  });

  afterAll(async () => {
    for (const p of projects) await deleteProjectNamespace(p.namespace, p.id);
    await platform?.stop();
    await github?.stop();
  });

  it("answers 401 without a session", async () => {
    expect(await platform.api.refusal("GET", "/api/v1/me")).toEqual({
      status: 401,
      code: "UNAUTHORIZED",
    });
    expect(await platform.api.status("GET", "/api/v1/projects")).toBe(401);
  });

  it("refuses someone who wasn't invited, and revokes their GitHub token", async () => {
    const outcome = await signInWithGithub(github, STRANGER.login);
    expect(outcome).toEqual({
      location: `${DASHBOARD_ORIGIN}/sign-in?error=not_invited`,
      sessionCookie: null,
    });
    expect(github.revoked).toContain(github.issued.at(-1));
  });

  it("signs in the bootstrap admin and keeps no GitHub token", async () => {
    const outcome = await signInWithGithub(github, ADMIN.login);
    expect(outcome.location).toBe(`${DASHBOARD_ORIGIN}/`);
    expect(outcome.sessionCookie).toMatch(/^mp_session=.{20,}/);
    expect(github.revoked).toContain(github.issued.at(-1));

    admin = client(outcome.sessionCookie!);
    expect(await admin.getMe()).toMatchObject({
      role: "ADMIN",
      githubLogin: ADMIN.login,
      authMode: "github",
    });
  });

  it("refuses changes without the dashboard's Origin", async () => {
    const session = (await signInWithGithub(github, ADMIN.login)).sessionCookie!;
    const noOrigin = createApiClient(apiBaseUrl(), { cookie: session });
    const otherSite = createApiClient(apiBaseUrl(), {
      cookie: session,
      origin: "http://evil.test",
    });
    for (const c of [noOrigin, otherSite]) {
      expect(await c.refusal("POST", "/api/v1/projects", { name: `E2E ${run} csrf` })).toEqual({
        status: 403,
        code: "ORIGIN_REJECTED",
      });
    }
    // Reading needs no Origin.
    expect(await noOrigin.status("GET", "/api/v1/me")).toBe(200);
  });

  it("lets an invited developer sign in", async () => {
    await admin.createInvite(DEVELOPER.login, "DEVELOPER");
    const outcome = await signInWithGithub(github, DEVELOPER.login);
    expect(outcome.location).toBe(`${DASHBOARD_ORIGIN}/`);
    developer = client(outcome.sessionCookie!);
    const me = await developer.getMe();
    expect(me).toMatchObject({ role: "DEVELOPER", githubLogin: DEVELOPER.login });
    developerId = me.id;
  });

  it("keeps a developer out of other people's projects", async () => {
    const adminProject = await admin.createProject(`E2E ${run} admin`);
    projects.push(adminProject);
    adminApp = await admin.createApplication(adminProject.id, {
      name: `e2e-${run}-a`,
      image: "nginx:1.29-alpine",
      containerPort: 80,
    });
    const devProject = await developer.createProject(`E2E ${run} dev`);
    projects.push(devProject);
    developerApp = await developer.createApplication(devProject.id, {
      name: `e2e-${run}-d`,
      image: "nginx:1.29-alpine",
      containerPort: 80,
    });

    expect((await developer.listProjects()).items.map((p) => p.id)).toEqual([devProject.id]);
    // Someone else's project and app look like they don't exist.
    for (const [method, path, body] of [
      ["GET", `/api/v1/projects/${adminProject.id}`],
      ["GET", `/api/v1/applications/${adminApp.id}`],
      ["POST", `/api/v1/applications/${adminApp.id}/deployments`, {}],
      ["PUT", `/api/v1/applications/${adminApp.id}/env`, { variables: [] }],
      ["GET", `/api/v1/applications/${adminApp.id}/logs`],
      ["DELETE", `/api/v1/projects/${adminProject.id}?confirm=${adminProject.slug}`],
    ] as const) {
      expect(await developer.refusal(method, path, body), `${method} ${path}`).toEqual({
        status: 404,
        code: "NOT_FOUND",
      });
    }
    // Admin pages are refused.
    for (const path of [
      "/api/v1/projects?all=true",
      "/api/v1/admin/overview",
      "/api/v1/users",
      "/api/v1/invites",
    ]) {
      expect(await developer.refusal("GET", path), path).toEqual({
        status: 403,
        code: "ADMIN_ONLY",
      });
    }
  });

  it("lets an admin see a developer's project but not deploy into it", async () => {
    expect((await admin.listProjects()).items).toHaveLength(1);
    expect((await admin.listProjects(true)).items).toHaveLength(2);
    expect(await admin.status("GET", `/api/v1/applications/${developerApp.id}`)).toBe(200);
    expect(
      await admin.refusal("POST", `/api/v1/applications/${developerApp.id}/deployments`, {}),
    ).toEqual({ status: 403, code: "NOT_OWNER" });
    expect(
      await admin.refusal("POST", `/api/v1/projects/${projects[1]!.id}/applications`, {
        name: `e2e-${run}-x`,
        image: "nginx:1.29-alpine",
        containerPort: 80,
      }),
    ).toEqual({ status: 403, code: "NOT_OWNER" });
  });

  it("signs a disabled developer out everywhere and refuses their next sign-in", async () => {
    await admin.updateUser(developerId, { disabled: true });
    expect(await developer.status("GET", "/api/v1/me")).toBe(401);
    expect((await signInWithGithub(github, DEVELOPER.login)).location).toBe(
      `${DASHBOARD_ORIGIN}/sign-in?error=disabled`,
    );
  });

  it("lets the admin delete everyone's apps and projects", async () => {
    for (const app of [adminApp, developerApp]) {
      await admin.deleteApplication(app.id, app.slug);
      await pollUntil(
        () => admin.status("GET", `/api/v1/applications/${app.id}`),
        (code) => code === 404,
        { timeoutMs: 30_000, intervalMs: 500, waitingFor: `app ${app.slug} to be deleted` },
      );
    }
    for (const project of projects) {
      await admin.deleteProject(project.id, project.slug);
      await pollUntil(
        () => admin.status("GET", `/api/v1/projects/${project.id}`),
        (code) => code === 404,
        { timeoutMs: 30_000, intervalMs: 500, waitingFor: `project ${project.slug} to be deleted` },
      );
    }
  });

  it("ends the session on sign-out", async () => {
    expect(await admin.status("POST", "/api/v1/auth/sign-out")).toBe(204);
    expect(await admin.status("GET", "/api/v1/me")).toBe(401);
  });
});
