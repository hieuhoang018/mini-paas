import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

async function createProject(user: CurrentUser, name = "Shop") {
  const res = await ctx.as(user)({ method: "POST", url: "/api/v1/projects", payload: { name } });
  return res.json() as { id: string };
}

const webApp = { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 };

describe("applications API", () => {
  it("creates an app with generated hostname, URL, and defaults", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);

    const res = await ctx.as(alice)({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: webApp,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      projectId: project.id,
      slug: "web",
      hostname: "web.localhost",
      url: "http://web.localhost:8080",
      image: "nginx:1.28-alpine",
      resources: { cpuMillicores: 100, memoryMiB: 128 },
      replicas: 1,
      healthCheckPath: null,
      status: "NOT_DEPLOYED",
      latestDeployment: null,
    });
  });

  it("lists and fetches apps", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const api = ctx.as(alice);
    const app = (
      await api({
        method: "POST",
        url: `/api/v1/projects/${project.id}/applications`,
        payload: webApp,
      })
    ).json();

    const list = await api({ method: "GET", url: `/api/v1/projects/${project.id}/applications` });
    expect(list.json().items).toEqual([app]);
    const one = await api({ method: "GET", url: `/api/v1/applications/${app.id}` });
    expect(one.json()).toEqual(app);
  });

  it("returns 409 when the hostname is taken by an app in another project", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const p1 = await createProject(alice, "One");
    const p2 = await createProject(alice, "Two");
    const api = ctx.as(alice);
    await api({ method: "POST", url: `/api/v1/projects/${p1.id}/applications`, payload: webApp });

    const res = await api({
      method: "POST",
      url: `/api/v1/projects/${p2.id}/applications`,
      payload: webApp,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("HOSTNAME_TAKEN");
  });

  it("rejects reserved slugs and bad images", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const project = await createProject(alice);
    const url = `/api/v1/projects/${project.id}/applications`;
    const api = ctx.as(alice);

    expect(
      (await api({ method: "POST", url, payload: { ...webApp, name: "API" } })).statusCode,
    ).toBe(400);
    expect(
      (await api({ method: "POST", url, payload: { ...webApp, image: "nginx; rm -rf /" } }))
        .statusCode,
    ).toBe(400);
  });

  it("hides other users' projects and apps", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const project = await createProject(alice);
    const app = (
      await ctx.as(alice)({
        method: "POST",
        url: `/api/v1/projects/${project.id}/applications`,
        payload: webApp,
      })
    ).json();

    const bobApi = ctx.as(bob);
    expect(
      (
        await bobApi({
          method: "POST",
          url: `/api/v1/projects/${project.id}/applications`,
          payload: webApp,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await bobApi({ method: "GET", url: `/api/v1/projects/${project.id}/applications` }))
        .statusCode,
    ).toBe(404);
    expect(
      (await bobApi({ method: "GET", url: `/api/v1/applications/${app.id}` })).statusCode,
    ).toBe(404);
  });
});
