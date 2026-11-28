import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

async function setupApp(user: CurrentUser) {
  const api = ctx.as(user);
  const project = (
    await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
  ).json();
  const app = (
    await api({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 },
    })
  ).json();
  return {
    api,
    project: project as { id: string; slug: string },
    app: app as { id: string; slug: string },
  };
}

const actions = (body: { items: Array<{ action: string }> }) => body.items.map((e) => e.action);

describe("audit events", () => {
  it("records each user action with its actor, newest first", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { api, project, app } = await setupApp(alice);
    const queued = (
      await api({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` })
    ).json();

    const res = await api({ method: "GET", url: `/api/v1/projects/${project.id}/events` });
    expect(res.statusCode).toBe(200);
    expect(actions(res.json())).toEqual([
      "deployment.queued",
      "application.created",
      "project.created",
    ]);
    expect(res.json().items[0]).toMatchObject({
      actor: { id: alice.id, email: "alice@example.test" },
      projectId: project.id,
      applicationId: app.id,
      deploymentId: queued.deploymentId,
      metadata: { image: "nginx:1.28-alpine" },
    });
  });

  it("lists only the app's own events on the app endpoint", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { api, app } = await setupApp(alice);
    await api({ method: "DELETE", url: `/api/v1/applications/${app.id}?confirm=${app.slug}` });

    const res = await api({ method: "GET", url: `/api/v1/applications/${app.id}/events` });
    expect(actions(res.json())).toEqual(["application.deletion_requested", "application.created"]);
  });

  it("records a project deletion request", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);
    const project = (
      await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Empty" } })
    ).json();
    await api({ method: "DELETE", url: `/api/v1/projects/${project.id}?confirm=${project.slug}` });

    const res = await api({ method: "GET", url: `/api/v1/projects/${project.id}/events` });
    expect(actions(res.json())).toEqual(["project.deletion_requested", "project.created"]);
  });

  it("paginates", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { api, project } = await setupApp(alice);

    const first = (
      await api({ method: "GET", url: `/api/v1/projects/${project.id}/events?limit=1` })
    ).json();
    expect(actions(first)).toEqual(["application.created"]);
    const second = (
      await api({
        method: "GET",
        url: `/api/v1/projects/${project.id}/events?limit=1&cursor=${first.nextCursor}`,
      })
    ).json();
    expect(actions(second)).toEqual(["project.created"]);
    expect(second.nextCursor).toBeNull();
  });

  it("returns 404 for another user's project or app", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const { project, app } = await setupApp(alice);

    const asBob = ctx.as(bob);
    expect(
      (await asBob({ method: "GET", url: `/api/v1/projects/${project.id}/events` })).statusCode,
    ).toBe(404);
    expect(
      (await asBob({ method: "GET", url: `/api/v1/applications/${app.id}/events` })).statusCode,
    ).toBe(404);
  });

  it("writes no event when the action fails", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { api, project } = await setupApp(alice);
    await api({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 },
    }); // 409 SLUG_TAKEN

    expect(await ctx.prisma.auditEvent.count({ where: { action: "application.created" } })).toBe(1);
  });
});
