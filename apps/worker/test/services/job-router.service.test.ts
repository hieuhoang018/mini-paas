import { describe, expect, it } from "vitest";
import { createJobRouter } from "../../src/services/job-router.service.js";
import type { ClaimedJob } from "../../src/types/job.types.js";
import { FakeJobRepository } from "../helpers/fakes.js";
import {
  makeBuildJob,
  makeDeleteAppJob,
  makeDeleteProjectJob,
  makeJob,
  silentLogger,
} from "../helpers/fixtures.js";

function setup() {
  const calls: string[] = [];
  const jobs = new FakeJobRepository();
  const router = createJobRouter({
    deploy: { process: async (job) => (calls.push(`deploy:${job.deploymentId}`), "ready") },
    build: { process: async (job) => (calls.push(`build:${job.buildId}`), "deploy-queued") },
    deletion: { process: async (job) => (calls.push(`delete:${job.kind}`), "deleted") },
    jobs,
    logger: silentLogger,
  });
  const run = (job: ClaimedJob) => router.process(job, new AbortController().signal);
  return { calls, jobs, run };
}

describe("job router", () => {
  it("sends each kind to its processor", async () => {
    const t = setup();
    await t.run(makeJob());
    await t.run(makeBuildJob());
    await t.run(makeDeleteAppJob());
    await t.run(makeDeleteProjectJob());
    expect(t.calls).toEqual([
      `deploy:${makeJob().deploymentId}`,
      `build:${makeBuildJob().buildId}`,
      "delete:DELETE_APPLICATION",
      "delete:DELETE_PROJECT",
    ]);
  });

  it("fails a job that is missing its target instead of leaving it stuck", async () => {
    const t = setup();
    const broken: ClaimedJob = { ...makeJob(), deploymentId: null };

    expect(await t.run(broken)).toBe("failed");
    expect(t.calls).toEqual([]);
    expect(t.jobs.events).toEqual([{ type: "fail", errorCode: "INTERNAL_ERROR" }]);
  });

  it("fails a build job without a build", async () => {
    const t = setup();
    expect(await t.run({ ...makeBuildJob(), buildId: null })).toBe("failed");
    expect(t.calls).toEqual([]);
  });
});
