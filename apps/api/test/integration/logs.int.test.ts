import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { FakeClusterReader, makePod } from "../helpers/fake-cluster.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const cluster = new FakeClusterReader(
  [makePod({ name: "web-pod" })],
  new Map([["web-pod", "GET / 200\nGET /favicon.ico 404\n"]]),
);
const ctx = useIntegrationApp({ cluster });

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
  return { project: project as { id: string; namespace: string }, app: app as { id: string } };
}

describe("GET /api/v1/applications/:id/logs", () => {
  it("returns the app's recent log lines, read from its project namespace", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { project, app } = await createApp(alice);

    const res = await ctx.as(alice)({
      method: "GET",
      url: `/api/v1/applications/${app.id}/logs?tail=20`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      applicationId: app.id,
      tail: 20,
      previous: false,
      pods: [{ pod: "web-pod", lines: ["GET / 200", "GET /favicon.ico 404"], truncated: false }],
    });
    expect(cluster.listCalls.at(-1)).toEqual({
      namespace: project.namespace,
      applicationId: app.id,
    });
  });

  it("returns 404 for another user's app", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const bob = await ctx.createUser("bob@example.test");
    const { app } = await createApp(alice);

    const res = await ctx.as(bob)({ method: "GET", url: `/api/v1/applications/${app.id}/logs` });
    expect(res.statusCode).toBe(404);
  });

  it("rejects a tail above the cap", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { app } = await createApp(alice);

    const res = await ctx.as(alice)({
      method: "GET",
      url: `/api/v1/applications/${app.id}/logs?tail=5000`,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION_FAILED");
  });
});
