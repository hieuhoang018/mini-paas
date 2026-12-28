import { describe, expect, it } from "vitest";
import type {
  HeartbeatInput,
  HeartbeatRepository,
} from "../../src/repositories/heartbeat.repository.js";
import { createHeartbeat } from "../../src/services/heartbeat.service.js";
import { FakeGateway } from "../helpers/fakes.js";
import { silentLogger } from "../helpers/fixtures.js";

function setup() {
  const beats: HeartbeatInput[] = [];
  const pruned: Date[] = [];
  let failWrites = false;
  const heartbeats: HeartbeatRepository = {
    async beat(input) {
      if (failWrites) throw new Error("db down");
      beats.push(input);
    },
    async prune(before) {
      pruned.push(before);
      return 0;
    },
  };
  const gateway = new FakeGateway();
  let clock = 1_000_000;
  const heartbeat = createHeartbeat({
    heartbeats,
    gateway,
    workerId: "w1",
    logger: silentLogger,
    now: () => clock,
  });
  return {
    heartbeat,
    gateway,
    beats,
    pruned,
    advance: (ms: number) => (clock += ms),
    failWrites: (v: boolean) => (failWrites = v),
  };
}

describe("heartbeat", () => {
  it("checks the cluster, writes the row, and prunes day-old rows", async () => {
    const t = setup();
    t.advance(10_000);
    await t.heartbeat.tick();
    expect(t.beats).toEqual([
      { workerId: "w1", startedAt: new Date(1_000_000), clusterOk: true, now: new Date(1_010_000) },
    ]);
    expect(t.pruned).toEqual([new Date(1_010_000 - 24 * 60 * 60 * 1000)]);
    expect(t.heartbeat.snapshot()).toEqual({
      startedAt: 1_000_000,
      databaseOkAt: 1_010_000,
      clusterOkAt: 1_010_000,
    });
  });

  it("records an unreachable cluster in the row and keeps the old cluster time", async () => {
    const t = setup();
    await t.heartbeat.tick();
    t.gateway.pingError = new Error("connection refused");
    t.advance(10_000);
    await t.heartbeat.tick();
    expect(t.beats.at(-1)?.clusterOk).toBe(false);
    expect(t.heartbeat.snapshot()).toMatchObject({
      clusterOkAt: 1_000_000,
      databaseOkAt: 1_010_000,
    });
  });

  it("survives a failed database write", async () => {
    const t = setup();
    t.failWrites(true);
    await expect(t.heartbeat.tick()).resolves.toBeUndefined();
    expect(t.heartbeat.snapshot().databaseOkAt).toBeNull();
    expect(t.heartbeat.snapshot().clusterOkAt).not.toBeNull();
  });

  it("times out a hung cluster check", async () => {
    const t = setup();
    t.gateway.ping = () => new Promise(() => {});
    const heartbeat = createHeartbeat({
      heartbeats: { beat: async () => {}, prune: async () => 0 },
      gateway: t.gateway,
      workerId: "w1",
      logger: silentLogger,
      pingTimeoutMs: 10,
    });
    await heartbeat.tick();
    expect(heartbeat.snapshot().clusterOkAt).toBeNull();
    expect(heartbeat.snapshot().databaseOkAt).not.toBeNull();
  });
});
