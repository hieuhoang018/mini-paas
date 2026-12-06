import { describe, expect, it } from "vitest";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

describe("GitHub endpoints without a configured App", () => {
  it("reports it and answers 503 instead of failing", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);
    expect((await api({ method: "GET", url: "/api/v1/github/status" })).json()).toEqual({
      configured: false,
      appSlug: null,
    });
    const link = await api({ method: "GET", url: "/api/v1/github/install-url" });
    expect(link.statusCode).toBe(503);
    expect(link.json().error.code).toBe("GITHUB_NOT_CONFIGURED");

    const project = (
      await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
    ).json();
    const create = await api({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: {
        name: "Hello",
        containerPort: 3000,
        github: { installationId: "0190a000-0000-7000-8000-0000000000f1", repositoryId: "1" },
      },
    });
    expect(create.statusCode).toBe(503);
  });

  it("still lists (empty) installations", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const res = await ctx.as(alice)({ method: "GET", url: "/api/v1/github/installations" });
    expect(res.json()).toEqual({ items: [] });
  });
});
