import { describe, expect, it } from "vitest";
import { OwnershipConflictError } from "../../src/errors/ownership-conflict.error.js";
import { createDeletionProcessor } from "../../src/services/deletion-processor.service.js";
import type { DeleteJob } from "../../src/types/job.types.js";
import {
  FakeDeletionRepository,
  FakeGateway,
  FakeJobRepository,
  fakeClock,
} from "../helpers/fakes.js";
import {
  APPLICATION_ID,
  NAMESPACE,
  PROJECT_ID,
  makeDeleteAppJob,
  makeDeleteProjectJob,
  silentLogger,
} from "../helpers/fixtures.js";

function setup() {
  const jobs = new FakeJobRepository();
  const deletions = new FakeDeletionRepository(jobs);
  const gateway = new FakeGateway();
  const processor = createDeletionProcessor({
    jobs,
    deletions,
    gateway,
    logger: silentLogger,
    now: fakeClock().now,
  });
  const run = (job: DeleteJob) => processor.process(job, new AbortController().signal);
  return { jobs, deletions, gateway, run };
}

const networkError = () =>
  Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });

describe("deletion processor", () => {
  it("deletes the app's cluster objects, then its record", async () => {
    const t = setup();

    expect(await t.run(makeDeleteAppJob())).toBe("deleted");
    expect(t.gateway.deleted).toEqual([`app:${NAMESPACE}/${PROJECT_ID}/${APPLICATION_ID}`]);
    expect(t.deletions.finished).toEqual([`app:${APPLICATION_ID}`]);
  });

  it("deletes the project namespace, then the project record", async () => {
    const t = setup();

    expect(await t.run(makeDeleteProjectJob())).toBe("deleted");
    expect(t.gateway.deleted).toEqual([`namespace:${NAMESPACE}/${PROJECT_ID}`]);
    expect(t.deletions.finished).toEqual([`project:${PROJECT_ID}`]);
  });

  it("keeps the record and retries when the cluster is unreachable", async () => {
    const t = setup();
    t.gateway.deleteError = networkError();

    expect(await t.run(makeDeleteAppJob())).toBe("retry-scheduled");
    expect(t.jobs.events.find((e) => e.type === "retry")).toMatchObject({
      errorCode: "K8S_UNAVAILABLE",
    });
    expect(t.deletions.finished).toEqual([]);
  });

  it("refuses objects MiniPaaS doesn't own, without retrying or removing the record", async () => {
    const t = setup();
    t.gateway.deleteError = new OwnershipConflictError("Namespace", NAMESPACE);

    expect(await t.run(makeDeleteProjectJob())).toBe("failed");
    expect(t.deletions.failedWith).toBe("INTERNAL_ERROR");
    expect(t.deletions.finished).toEqual([]);
  });

  it("marks a reclaimed job with no attempts left as failed, without deleting", async () => {
    const t = setup();

    const job = makeDeleteAppJob({ attemptCount: 6, lastErrorCode: "K8S_UNAVAILABLE" });
    expect(await t.run(job)).toBe("failed");
    expect(t.deletions.failedWith).toBe("K8S_UNAVAILABLE");
    expect(t.gateway.deleted).toEqual([]);
  });

  it("stops without writing when the lease is lost", async () => {
    const t = setup();
    t.jobs.leaseLost = true;

    expect(await t.run(makeDeleteAppJob())).toBe("lease-lost");
  });
});
