import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp({
  limits: {
    projectsPerUser: 2,
    appsPerProject: 2,
    projectQuota: { cpuMillicores: 1000, memoryMiB: 8192, pods: 20 },
  },
});

const createProject = (user: CurrentUser, name: string) =>
  ctx.as(user)({ method: "POST", url: "/api/v1/projects", payload: { name } });
const createApp = (user: CurrentUser, projectId: string, name: string) =>
  ctx.as(user)({
    method: "POST",
    url: `/api/v1/projects/${projectId}/applications`,
    payload: { name, image: "nginx:1.28-alpine", containerPort: 80 },
  });
const deploy = (user: CurrentUser, appId: string, cpuMillicores: number) =>
  ctx.as(user)({
    method: "POST",
    url: `/api/v1/applications/${appId}/deployments`,
    payload: { resources: { cpuMillicores, memoryMiB: 128 } },
  });

/** What the worker does when a rollout finishes. */
async function finishDeploys(appId: string) {
  await ctx.prisma.deployment.updateMany({
    where: { applicationId: appId },
    data: { status: "READY" },
  });
  await ctx.prisma.application.update({ where: { id: appId }, data: { status: "RUNNING" } });
}

describe("platform limits", () => {
  it("shows the per-user limits on /me", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const me = await ctx.as(alice)({ method: "GET", url: "/api/v1/me" });
    expect(me.json().limits).toEqual({ projectsPerUser: 2, appsPerProject: 2 });
  });

  it("caps projects per user; projects being deleted don't count", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    expect((await createProject(alice, "One")).statusCode).toBe(201);
    const second = (await createProject(alice, "Two")).json();

    const refused = await createProject(alice, "Three");
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatchObject({
      code: "PROJECT_LIMIT_REACHED",
      message: "You can have up to 2 projects. Delete one to create another.",
      details: { limit: 2 },
    });
    // Per user, and admins are held to the same limit.
    expect((await createProject(admin, "Mine")).statusCode).toBe(201);

    await ctx.prisma.project.update({ where: { id: second.id }, data: { status: "DELETING" } });
    expect((await createProject(alice, "Three")).statusCode).toBe(201);
  });

  it("caps apps per project", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = (await createProject(alice, "Shop")).json();
    expect((await createApp(alice, project.id, "A")).statusCode).toBe(201);
    expect((await createApp(alice, project.id, "B")).statusCode).toBe(201);

    const refused = await createApp(alice, project.id, "C");
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("APP_LIMIT_REACHED");
    expect(await ctx.prisma.application.count()).toBe(2);
  });

  it("refuses a deploy that wouldn't fit the project quota during its rollout", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = (await createProject(alice, "Shop")).json();
    const a = (await createApp(alice, project.id, "A")).json();
    const b = (await createApp(alice, project.id, "B")).json();

    // A first deploy may use the whole quota: there is no old pod to keep running.
    expect((await deploy(alice, a.id, 1000)).statusCode).toBe(202);
    await finishDeploys(a.id);
    // A redeploy runs the old and new pod together: 1000m + 1000m.
    const refused = await deploy(alice, a.id, 1000);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatchObject({
      code: "PROJECT_QUOTA_EXCEEDED",
      details: { resource: "cpu", needed: 2000, limit: 1000 },
    });
    expect(refused.json().error.message).toMatch(/needs 2 vCPU .* over its 1 vCPU quota/);
    // Nothing changed: no deployment queued, the app keeps its settings.
    expect(await ctx.prisma.deployment.count({ where: { applicationId: a.id } })).toBe(1);
    const saved = await ctx.prisma.application.findUniqueOrThrow({ where: { id: a.id } });
    expect(saved).toMatchObject({ cpuMillicores: 1000, status: "RUNNING" });

    // Other apps count too.
    await ctx.prisma.application.update({ where: { id: a.id }, data: { cpuMillicores: 400 } });
    expect((await deploy(alice, b.id, 400)).statusCode).toBe(202);
    expect((await deploy(alice, a.id, 400)).json().error).toMatchObject({
      code: "PROJECT_QUOTA_EXCEEDED",
      details: { needed: 1200 },
    });
  });

  it("reports the project's usage to its owner and admins", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    const project = (await createProject(alice, "Shop")).json();
    const a = (await createApp(alice, project.id, "A")).json();
    await createApp(alice, project.id, "B");
    await deploy(alice, a.id, 300);

    const url = `/api/v1/projects/${project.id}/quota`;
    const usage = await ctx.as(alice)({ method: "GET", url });
    expect(usage.json()).toEqual({
      apps: { used: 2, limit: 2 },
      cpuMillicores: { used: 300, limit: 1000 },
      memoryMiB: { used: 128, limit: 8192 },
      pods: { used: 1, limit: 20 },
    });
    expect((await ctx.as(admin)({ method: "GET", url })).json()).toEqual(usage.json());
    expect((await ctx.as(bob)({ method: "GET", url })).statusCode).toBe(404);
  });
});
