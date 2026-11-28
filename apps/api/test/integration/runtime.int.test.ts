import { describe, expect, it } from "vitest";
import { FakeClusterReader, makePod } from "../helpers/fake-cluster.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const cluster = new FakeClusterReader([
  makePod({ name: "web-pod", ready: false, reason: "ImagePullBackOff" }),
]);
const ctx = useIntegrationApp({ cluster });

describe("GET /api/v1/applications/:id/runtime", () => {
  it("returns live pod status from the app's project namespace", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);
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

    const res = await api({ method: "GET", url: `/api/v1/applications/${app.id}/runtime` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      applicationId: app.id,
      desiredReplicas: 1,
      readyReplicas: 0,
      pods: [{ name: "web-pod", ready: false, reason: "ImagePullBackOff" }],
    });
    expect(cluster.listCalls.at(-1)?.namespace).toBe(project.namespace);
  });
});
