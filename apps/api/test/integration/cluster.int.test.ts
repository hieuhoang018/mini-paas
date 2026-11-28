import { describe, expect, it } from "vitest";
import { FakeClusterReader } from "../helpers/fake-cluster.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const cluster = new FakeClusterReader();
const ctx = useIntegrationApp({ cluster });

describe("GET /api/v1/cluster", () => {
  it("returns whether the cluster is reachable", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const api = ctx.as(alice);

    const up = await api({ method: "GET", url: "/api/v1/cluster" });
    expect(up.statusCode).toBe(200);
    expect(up.json()).toMatchObject({ status: "reachable" });

    cluster.pingError = new Error("down");
    expect((await api({ method: "GET", url: "/api/v1/cluster" })).json()).toMatchObject({
      status: "unreachable",
    });
  });
});
