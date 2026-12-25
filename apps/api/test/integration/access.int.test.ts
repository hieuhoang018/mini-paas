import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

/** Alice (developer) owns a project with an app and a deployment. */
async function setup() {
  const alice = await ctx.createUser("alice@example.test");
  const bob = await ctx.createUser("bob@example.test");
  const admin = await ctx.createUser("admin@example.test", "ADMIN");
  const asAlice = ctx.as(alice);
  const project = (
    await asAlice({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
  ).json();
  const app = (
    await asAlice({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 },
    })
  ).json();
  const deploy = (
    await asAlice({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` })
  ).json();
  await ctx.prisma.deployment.update({
    where: { id: deploy.deploymentId },
    data: { status: "READY" },
  });
  return { alice, bob, admin, project, app, deploymentId: deploy.deploymentId as string };
}

const reads = (s: Awaited<ReturnType<typeof setup>>) => [
  `/api/v1/projects/${s.project.id}`,
  `/api/v1/projects/${s.project.id}/applications`,
  `/api/v1/projects/${s.project.id}/events`,
  `/api/v1/applications/${s.app.id}`,
  `/api/v1/applications/${s.app.id}/deployments`,
  `/api/v1/applications/${s.app.id}/builds`,
  `/api/v1/applications/${s.app.id}/events`,
  `/api/v1/deployments/${s.deploymentId}`,
];

const get = (user: CurrentUser, url: string) => ctx.as(user)({ method: "GET", url });

describe("access between users (§17 security tests)", () => {
  it("hides other developers' resources entirely (404, never 403)", async () => {
    const s = await setup();
    for (const url of reads(s)) {
      const res = await get(s.bob, url);
      expect(res.statusCode, url).toBe(404);
    }
    const writes = [
      {
        method: "POST" as const,
        url: `/api/v1/projects/${s.project.id}/applications`,
        payload: { name: "X", image: "nginx", containerPort: 80 },
      },
      { method: "POST" as const, url: `/api/v1/applications/${s.app.id}/deployments` },
      { method: "DELETE" as const, url: `/api/v1/applications/${s.app.id}?confirm=web` },
      { method: "DELETE" as const, url: `/api/v1/projects/${s.project.id}?confirm=shop` },
    ];
    for (const req of writes) expect((await ctx.as(s.bob)(req)).statusCode, req.url).toBe(404);
    expect((await get(s.bob, "/api/v1/projects")).json().items).toEqual([]);
  });

  it("lets admins view everything", async () => {
    const s = await setup();
    for (const url of reads(s)) {
      const res = await get(s.admin, url);
      expect(res.statusCode, url).toBe(200);
    }
    const project = (await get(s.admin, `/api/v1/projects/${s.project.id}`)).json();
    expect(project.ownerId).toBe(s.alice.id);
  });

  it("lists all projects only for admins who ask", async () => {
    const s = await setup();
    expect((await get(s.admin, "/api/v1/projects")).json().items).toEqual([]);
    const all = (await get(s.admin, "/api/v1/projects?all=true")).json().items;
    expect(all.map((p: { id: string }) => p.id)).toEqual([s.project.id]);
    expect(all[0].owner).toEqual({ id: s.alice.id, name: s.alice.email });
    const res = await get(s.alice, "/api/v1/projects?all=true");
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("ADMIN_ONLY");
  });

  it("doesn't let admins create apps in or deploy others' projects", async () => {
    const s = await setup();
    const asAdmin = ctx.as(s.admin);
    for (const req of [
      {
        method: "POST" as const,
        url: `/api/v1/projects/${s.project.id}/applications`,
        payload: { name: "X", image: "nginx", containerPort: 80 },
      },
      { method: "POST" as const, url: `/api/v1/applications/${s.app.id}/deployments` },
    ]) {
      const res = await asAdmin(req);
      expect(res.statusCode, req.url).toBe(403);
      expect(res.json().error.code).toBe("NOT_OWNER");
    }
    expect(await ctx.prisma.application.count()).toBe(1);
    expect(await ctx.prisma.deployment.count()).toBe(1);
  });

  it("lets admins delete others' apps and projects, audited as the admin", async () => {
    const s = await setup();
    const asAdmin = ctx.as(s.admin);
    const res = await asAdmin({
      method: "DELETE",
      url: `/api/v1/applications/${s.app.id}?confirm=web`,
    });
    expect(res.statusCode).toBe(202);
    const event = await ctx.prisma.auditEvent.findFirstOrThrow({
      where: { action: "application.deletion_requested" },
    });
    expect(event.actorId).toBe(s.admin.id);

    // The app's record goes once the worker finishes; then the project can go too.
    await ctx.prisma.job.deleteMany();
    await ctx.prisma.deployment.deleteMany();
    await ctx.prisma.application.deleteMany();
    const project = await asAdmin({
      method: "DELETE",
      url: `/api/v1/projects/${s.project.id}?confirm=shop`,
    });
    expect(project.statusCode).toBe(202);
  });

  it("refuses browser requests from foreign sites under dev auth", async () => {
    const s = await setup();
    const create = (origin?: string) =>
      ctx.as(s.alice)({
        method: "POST",
        url: "/api/v1/projects",
        payload: { name: `Other ${origin ?? "curl"}`.replace(/[^A-Za-z ]/g, "") },
        headers: origin ? { origin } : {},
      });
    const foreign = await create("https://evil.example");
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json().error.code).toBe("ORIGIN_REJECTED");
    expect((await create("http://localhost:3000")).statusCode).toBe(201);
    expect((await create()).statusCode).toBe(201);
  });
});
