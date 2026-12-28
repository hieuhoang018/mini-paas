import { describe, expect, it } from "vitest";
import { createHeartbeatRepository } from "../../src/repositories/heartbeat.repository.js";
import { useTestDatabase } from "../helpers/test-database.js";

const prisma = useTestDatabase();
const heartbeats = createHeartbeatRepository(prisma);

describe("heartbeat repository", () => {
  it("creates the worker's row once and then only moves last_seen_at", async () => {
    const startedAt = new Date("2026-12-28T10:00:00Z");
    await heartbeats.beat({ workerId: "w1", startedAt, clusterOk: true, now: startedAt });
    const later = new Date("2026-12-28T10:00:10Z");
    await heartbeats.beat({ workerId: "w1", startedAt: later, clusterOk: false, now: later });

    expect(await prisma.workerHeartbeat.findMany()).toEqual([
      { workerId: "w1", startedAt, lastSeenAt: later, clusterOk: false },
    ]);
  });

  it("prunes rows not seen since a cutoff", async () => {
    const old = new Date("2026-12-26T10:00:00Z");
    const recent = new Date("2026-12-28T10:00:00Z");
    await heartbeats.beat({ workerId: "old", startedAt: old, clusterOk: true, now: old });
    await heartbeats.beat({ workerId: "new", startedAt: recent, clusterOk: true, now: recent });

    expect(await heartbeats.prune(new Date("2026-12-27T10:00:00Z"))).toBe(1);
    expect((await prisma.workerHeartbeat.findMany()).map((r) => r.workerId)).toEqual(["new"]);
  });
});
