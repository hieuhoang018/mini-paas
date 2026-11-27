import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

async function createApp(user: CurrentUser) {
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
  return app as { id: string };
}

/** Simulates the worker finishing a deployment (step 4 will do this for real). */
async function finish(deploymentId: string) {
  await ctx.prisma.deployment.update({ where: { id: deploymentId }, data: { status: "READY" } });
}

describe("deployments API", () => {
  it("queues a deployment with a job and returns 202", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);

    const res = await ctx.as(alice)({
      method: "POST",
      url: `/api/v1/applications/${app.id}/deployments`,
    });
    expect(res.statusCode).toBe(202);
    const { deploymentId, status } = res.json();
    expect(status).toBe("QUEUED");

    const row = await ctx.prisma.deployment.findUniqueOrThrow({
      where: { id: deploymentId },
      include: { job: true, application: true },
    });
    expect(row).toMatchObject({
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      requestedById: alice.id,
      job: { status: "PENDING", attemptCount: 0 },
      application: { status: "DEPLOYING" },
    });
  });

  it("applies overrides to both the snapshot and the app's desired settings", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const api = ctx.as(alice);

    const { deploymentId } = (
      await api({
        method: "POST",
        url: `/api/v1/applications/${app.id}/deployments`,
        payload: {
          image: "nginx:1.29-alpine",
          resources: { memoryMiB: 256 },
          healthCheckPath: "/",
        },
      })
    ).json();

    const deployment = (
      await api({ method: "GET", url: `/api/v1/deployments/${deploymentId}` })
    ).json();
    expect(deployment).toMatchObject({
      image: "nginx:1.29-alpine",
      resources: { cpuMillicores: 100, memoryMiB: 256 },
      healthCheckPath: "/",
      status: "QUEUED",
      error: null,
    });

    const updated = (await api({ method: "GET", url: `/api/v1/applications/${app.id}` })).json();
    expect(updated).toMatchObject({
      image: "nginx:1.29-alpine",
      resources: { memoryMiB: 256 },
      healthCheckPath: "/",
      latestDeployment: { id: deploymentId },
    });
  });

  it("rejects a second deployment while one is in progress", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const api = ctx.as(alice);
    const url = `/api/v1/applications/${app.id}/deployments`;

    const first = (await api({ method: "POST", url })).json();
    const second = await api({ method: "POST", url });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe("DEPLOYMENT_IN_PROGRESS");

    await finish(first.deploymentId);
    expect((await api({ method: "POST", url })).statusCode).toBe(202);
  });

  it("allows only one of several concurrent deploy requests", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const api = ctx.as(alice);
    const url = `/api/v1/applications/${app.id}/deployments`;

    const results = await Promise.all(
      Array.from({ length: 5 }, () => api({ method: "POST", url })),
    );
    const codes = results.map((r) => r.statusCode).sort();
    expect(codes).toEqual([202, 409, 409, 409, 409]);
    expect(await ctx.prisma.deployment.count()).toBe(1);
  });

  it("pages through history newest first", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const api = ctx.as(alice);
    const url = `/api/v1/applications/${app.id}/deployments`;

    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const { deploymentId } = (await api({ method: "POST", url })).json();
      ids.push(deploymentId);
      await finish(deploymentId);
    }

    const page1 = (await api({ method: "GET", url: `${url}?limit=2` })).json();
    expect(page1.items.map((d: { id: string }) => d.id)).toEqual([ids[2], ids[1]]);
    expect(page1.nextCursor).toBe(ids[1]);

    const page2 = (
      await api({ method: "GET", url: `${url}?limit=2&cursor=${page1.nextCursor}` })
    ).json();
    expect(page2.items.map((d: { id: string }) => d.id)).toEqual([ids[0]]);
    expect(page2.nextCursor).toBeNull();
  });

  it("hides other users' apps and deployments", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const app = await createApp(alice);
    const { deploymentId } = (
      await ctx.as(alice)({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` })
    ).json();
    await finish(deploymentId);

    const bobApi = ctx.as(bob);
    expect(
      (await bobApi({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` }))
        .statusCode,
    ).toBe(404);
    expect(
      (await bobApi({ method: "GET", url: `/api/v1/applications/${app.id}/deployments` }))
        .statusCode,
    ).toBe(404);
    expect(
      (await bobApi({ method: "GET", url: `/api/v1/deployments/${deploymentId}` })).statusCode,
    ).toBe(404);
    expect(await ctx.prisma.deployment.count()).toBe(1);
  });

  it("validates overrides", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const app = await createApp(alice);
    const res = await ctx.as(alice)({
      method: "POST",
      url: `/api/v1/applications/${app.id}/deployments`,
      payload: { resources: { cpuMillicores: 999999 } },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details.issues[0].path).toBe("resources.cpuMillicores");
  });
});
