import { describe, expect, it } from "vitest";
import { createWorkerLoop } from "../../src/services/worker-loop.service.js";
import type { ClaimedJob } from "../../src/types/job.types.js";
import type { DeploymentProcessor } from "../../src/types/processor.types.js";
import { FakeJobRepository } from "../helpers/fakes.js";
import { makeJob, silentLogger } from "../helpers/fixtures.js";

function setup(processorImpl?: (job: ClaimedJob) => Promise<never>) {
  const jobs = new FakeJobRepository();
  const processed: string[] = [];
  const controller = new AbortController();
  const sleeps: number[] = [];
  const processor: DeploymentProcessor = {
    process: async (job) => {
      processed.push(job.id);
      if (processorImpl) return processorImpl(job);
      return "ready";
    },
  };
  const loop = createWorkerLoop({
    jobs,
    processor,
    logger: silentLogger,
    workerId: "w1",
    leaseMs: 30_000,
    pollIntervalMs: 2_000,
    errorBackoffMs: 5_000,
    // Stop after the loop has gone idle a few times.
    sleep: async (ms) => {
      sleeps.push(ms);
      if (sleeps.length >= 3) controller.abort();
    },
  });
  return { jobs, processed, sleeps, run: () => loop.run(controller.signal) };
}

describe("worker loop", () => {
  it("processes queued jobs one at a time, then polls when idle", async () => {
    const t = setup();
    t.jobs.queue = [makeJob({ id: "a" }), makeJob({ id: "b" })];

    await t.run();
    expect(t.processed).toEqual(["a", "b"]);
    expect(t.sleeps).toEqual([2_000, 2_000, 2_000]);
  });

  it("keeps running after a claim error, backing off first", async () => {
    const t = setup();
    t.jobs.claimError = new Error("db down");

    await t.run();
    expect(t.sleeps).toEqual([5_000, 5_000, 5_000]);
  });

  it("keeps running when processing throws", async () => {
    const t = setup(async () => {
      throw new Error("final write failed");
    });
    t.jobs.queue = [makeJob({ id: "a" }), makeJob({ id: "b" })];

    await t.run();
    expect(t.processed).toEqual(["a", "b"]);
  });

  it("returns immediately when already aborted", async () => {
    const jobs = new FakeJobRepository();
    const controller = new AbortController();
    controller.abort();
    const loop = createWorkerLoop({
      jobs,
      processor: { process: async () => "ready" },
      logger: silentLogger,
      workerId: "w1",
      leaseMs: 30_000,
      pollIntervalMs: 2_000,
    });
    await expect(loop.run(controller.signal)).resolves.toBeUndefined();
  });
});
