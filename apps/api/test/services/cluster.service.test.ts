import { describe, expect, it } from "vitest";
import { createClusterService } from "../../src/services/cluster.service.js";
import { FakeClusterReader } from "../helpers/fake-cluster.js";

const NOW = new Date("2026-11-29T10:00:00.000Z");

describe("cluster service", () => {
  it("reports reachable when the cluster answers", async () => {
    const service = createClusterService({ cluster: new FakeClusterReader(), now: () => NOW });
    expect(await service.getStatus()).toEqual({
      status: "reachable",
      checkedAt: NOW.toISOString(),
    });
  });

  it("reports unreachable when the ping fails", async () => {
    const cluster = new FakeClusterReader();
    cluster.pingError = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    expect((await createClusterService({ cluster }).getStatus()).status).toBe("unreachable");
  });

  it("reports unreachable when the ping hangs past the timeout", async () => {
    const cluster = new FakeClusterReader();
    cluster.ping = () => new Promise(() => undefined);
    const service = createClusterService({ cluster, timeoutMs: 20 });
    expect((await service.getStatus()).status).toBe("unreachable");
  });

  it("reports not configured without cluster access", async () => {
    expect((await createClusterService({ cluster: undefined }).getStatus()).status).toBe(
      "not_configured",
    );
  });
});
