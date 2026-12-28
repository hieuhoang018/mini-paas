import { describe, expect, it } from "vitest";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

describe("projects API", () => {
  it("rejects requests without a user", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/v1/projects" });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("UNAUTHORIZED");
  });

  it("returns the current user", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const res = await ctx.as(alice)({ method: "GET", url: "/api/v1/me" });
    expect(res.json()).toEqual({
      id: alice.id,
      name: "alice@example.test",
      email: "alice@example.test",
      role: "DEVELOPER",
      githubLogin: null,
      authMode: "github",
      limits: { projectsPerUser: 5, appsPerProject: 10 },
    });
  });

  it("creates, lists, and fetches a project", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);

    const created = await api({
      method: "POST",
      url: "/api/v1/projects",
      payload: { name: "My Shop" },
    });
    expect(created.statusCode).toBe(201);
    const project = created.json();
    expect(project).toMatchObject({ name: "My Shop", slug: "my-shop" });
    expect(project.namespace).toBe(`mp-${project.id.replaceAll("-", "").slice(0, 12)}`);

    const list = await api({ method: "GET", url: "/api/v1/projects" });
    expect(list.json().items.map((p: { id: string }) => p.id)).toEqual([project.id]);

    const one = await api({ method: "GET", url: `/api/v1/projects/${project.id}` });
    expect(one.json()).toEqual(project);
  });

  it("returns 409 for a duplicate slug of the same owner only", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const payload = { name: "Shop" };
    await ctx.as(alice)({ method: "POST", url: "/api/v1/projects", payload });

    const dup = await ctx.as(alice)({ method: "POST", url: "/api/v1/projects", payload });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe("SLUG_TAKEN");

    const other = await ctx.as(bob)({ method: "POST", url: "/api/v1/projects", payload });
    expect(other.statusCode).toBe(201);
  });

  it("hides other users' projects", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const project = (
      await ctx.as(alice)({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
    ).json();

    const res = await ctx.as(bob)({ method: "GET", url: `/api/v1/projects/${project.id}` });
    expect(res.statusCode).toBe(404);
    expect((await ctx.as(bob)({ method: "GET", url: "/api/v1/projects" })).json().items).toEqual(
      [],
    );
  });

  it("validates input", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);

    const missing = await api({ method: "POST", url: "/api/v1/projects", payload: {} });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.details.issues[0].path).toBe("name");

    const sneaky = await api({
      method: "POST",
      url: "/api/v1/projects",
      payload: { name: "x", namespaceName: "kube-system" },
    });
    expect(sneaky.statusCode).toBe(400);

    const badId = await api({ method: "GET", url: "/api/v1/projects/not-a-uuid" });
    expect(badId.statusCode).toBe(400);
  });
});
