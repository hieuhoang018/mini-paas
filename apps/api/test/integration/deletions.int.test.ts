import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

async function createProject(user: CurrentUser, name = "Shop") {
  const res = await ctx.as(user)({ method: "POST", url: "/api/v1/projects", payload: { name } });
  return res.json() as { id: string; slug: string; namespace: string };
}

async function createApp(user: CurrentUser, projectId: string, name = "Web") {
  const res = await ctx.as(user)({
    method: "POST",
    url: `/api/v1/projects/${projectId}/applications`,
    payload: { name, image: "nginx:1.28-alpine", containerPort: 80 },
  });
  return res.json() as { id: string; slug: string };
}

describe("DELETE /api/v1/applications/:id", () => {
  it("marks the app DELETING and queues a delete job with a snapshot of its target", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);

    const res = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}?confirm=${app.slug}`,
    });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ status: "DELETING" });

    const shown = await ctx.as(alice)({ method: "GET", url: `/api/v1/applications/${app.id}` });
    expect(shown.json().status).toBe("DELETING");
    expect(await ctx.prisma.job.findMany()).toMatchObject([
      {
        kind: "DELETE_APPLICATION",
        status: "PENDING",
        projectId: project.id,
        applicationId: app.id,
        namespace: project.namespace,
        requestedById: alice.id,
        deploymentId: null,
      },
    ]);
  });

  it("is idempotent while the delete job is pending", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);
    const del = () =>
      ctx.as(alice)({
        method: "DELETE",
        url: `/api/v1/applications/${app.id}?confirm=${app.slug}`,
      });

    expect((await del()).statusCode).toBe(202);
    expect((await del()).statusCode).toBe(202);
    expect(await ctx.prisma.job.count({ where: { kind: "DELETE_APPLICATION" } })).toBe(1);
  });

  it("requires ?confirm with the app's slug", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);

    const missing = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}`,
    });
    expect(missing.json().error.code).toBe("VALIDATION_FAILED");
    const wrong = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}?confirm=other`,
    });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.code).toBe("CONFIRMATION_MISMATCH");
    expect(await ctx.prisma.job.count()).toBe(0);
  });

  it("rejects deletion while a deployment is in progress", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);
    await ctx.as(alice)({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` });

    const res = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}?confirm=${app.slug}`,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("DEPLOYMENT_IN_PROGRESS");
  });

  it("rejects new deployments once deletion was requested", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);
    await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}?confirm=${app.slug}`,
    });

    const res = await ctx.as(alice)({
      method: "POST",
      url: `/api/v1/applications/${app.id}/deployments`,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("APPLICATION_DELETING");
  });

  it("returns 404 for another user's app", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const project = await createProject(alice);
    const app = await createApp(alice, project.id);

    const res = await ctx.as(bob)({
      method: "DELETE",
      url: `/api/v1/applications/${app.id}?confirm=${app.slug}`,
    });
    expect(res.statusCode).toBe(404);
    expect(await ctx.prisma.job.count()).toBe(0);
  });
});

describe("DELETE /api/v1/projects/:id", () => {
  it("refuses while the project still has apps", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    await createApp(alice, project.id);

    const res = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/projects/${project.id}?confirm=${project.slug}`,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({
      code: "PROJECT_NOT_EMPTY",
      message: "Delete the project's 1 app first",
    });
  });

  it("marks an empty project DELETING and queues a namespace delete job", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);

    const res = await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/projects/${project.id}?confirm=${project.slug}`,
    });
    expect(res.statusCode).toBe(202);

    const shown = await ctx.as(alice)({ method: "GET", url: `/api/v1/projects/${project.id}` });
    expect(shown.json().status).toBe("DELETING");
    expect(await ctx.prisma.job.findMany()).toMatchObject([
      {
        kind: "DELETE_PROJECT",
        projectId: project.id,
        applicationId: null,
        namespace: project.namespace,
      },
    ]);
  });

  it("rejects new apps in a project being deleted", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    await ctx.as(alice)({
      method: "DELETE",
      url: `/api/v1/projects/${project.id}?confirm=${project.slug}`,
    });

    const res = await ctx.as(alice)({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Late", image: "nginx:1.28-alpine", containerPort: 80 },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("PROJECT_DELETING");
  });

  it("returns 404 for another user's project", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const project = await createProject(alice);

    const res = await ctx.as(bob)({
      method: "DELETE",
      url: `/api/v1/projects/${project.id}?confirm=${project.slug}`,
    });
    expect(res.statusCode).toBe(404);
  });
});
