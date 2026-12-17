import {
  RegistryUnavailableError,
  type DigestResult,
  type ImageDigestResolver,
} from "@minipaas/github";
import { describe, expect, it } from "vitest";
import { createBuildDeployProcessor } from "../../src/services/build-deploy-processor.service.js";
import type { BuildDeployContext } from "../../src/types/build.types.js";
import type { DeployBuildJob } from "../../src/types/job.types.js";
import { FakeBuildRepository, FakeJobRepository, fakeClock } from "../helpers/fakes.js";
import {
  COMMIT_SHA,
  DIGEST,
  makeBuildContext,
  makeBuildJob,
  silentLogger,
} from "../helpers/fixtures.js";

class FakeRegistry implements ImageDigestResolver {
  readonly registryHost = "ghcr.io";
  readonly requests: string[] = [];
  result: DigestResult = { status: "found", digest: DIGEST };
  error: unknown;

  async resolve(repository: string, tag: string): Promise<DigestResult> {
    this.requests.push(`${repository}:${tag}`);
    if (this.error) throw this.error;
    return this.result;
  }
}

function setup(context: BuildDeployContext | null = makeBuildContext()) {
  const clock = fakeClock();
  const jobs = new FakeJobRepository();
  const builds = new FakeBuildRepository(context, jobs);
  const registry = new FakeRegistry();
  const processor = createBuildDeployProcessor({
    jobs,
    builds,
    registry,
    logger: silentLogger,
    busyRetryMs: 5_000,
    now: clock.now,
  });
  const run = (job: DeployBuildJob = makeBuildJob()) =>
    processor.process(job, new AbortController().signal);
  return { jobs, builds, registry, run, clock };
}

describe("build deploy processor", () => {
  it("resolves the commit tag and queues a deployment pinned to the digest", async () => {
    const t = setup();

    expect(await t.run()).toBe("deploy-queued");
    expect(t.registry.requests).toEqual([`octo/app:${COMMIT_SHA}`]);
    expect(t.builds.queued).toEqual([{ image: `ghcr.io/octo/app@${DIGEST}`, digest: DIGEST }]);
    expect(t.builds.notDeployed).toBeUndefined();
  });

  it.each([
    [{ status: "not_found" }, "IMAGE_NOT_FOUND"],
    [{ status: "denied" }, "IMAGE_NOT_PUBLIC"],
    [{ status: "invalid" }, "INVALID_IMAGE"],
  ] as const)("records %j as %s and queues nothing", async (result, code) => {
    const t = setup();
    t.registry.result = result;

    expect(await t.run()).toBe("failed");
    expect(t.builds.notDeployed).toBe(code);
    expect(t.builds.queued).toEqual([]);
  });

  it("refuses an image repository on another registry without asking any registry", async () => {
    const t = setup(makeBuildContext({ imageReference: "docker.io/octo/app" }));

    expect(await t.run()).toBe("failed");
    expect(t.builds.notDeployed).toBe("INVALID_IMAGE");
    expect(t.registry.requests).toEqual([]);
  });

  it("skips handled builds, deleting apps, and unsuccessful builds without the registry", async () => {
    for (const ctx of [
      null,
      makeBuildContext({ deploymentId: "d1" }),
      makeBuildContext({ applicationStatus: "DELETING" }),
      makeBuildContext({ status: "FAILED" }),
    ]) {
      const t = setup(ctx);
      expect(await t.run()).toBe("skipped");
      expect(t.jobs.events).toEqual([{ type: "complete" }]);
      expect(t.registry.requests).toEqual([]);
      expect(t.builds.notDeployed).toBeUndefined();
    }
  });

  it("records a superseded build without deploying it", async () => {
    const t = setup(makeBuildContext({ newerBuildDeployed: true }));

    expect(await t.run()).toBe("skipped");
    expect(t.builds.notDeployed).toBe("SUPERSEDED");
    expect(t.registry.requests).toEqual([]);
  });

  it("waits without using up an attempt while another deployment runs", async () => {
    const t = setup();
    t.builds.queueResult = { status: "busy" };

    expect(await t.run()).toBe("postponed");
    expect(t.jobs.events.at(-1)).toEqual({
      type: "release",
      nextAttemptAt: new Date(t.clock.now() + 5_000),
    });
    expect(t.builds.notDeployed).toBeUndefined();
  });

  it("honours what the locked re-check finds", async () => {
    const skipped = setup();
    skipped.builds.queueResult = { status: "blocked", blocker: { kind: "done" } };
    expect(await skipped.run()).toBe("skipped");
    expect(skipped.jobs.events.at(-1)).toEqual({ type: "complete" });

    const superseded = setup();
    superseded.builds.queueResult = {
      status: "blocked",
      blocker: { kind: "not_deployed", code: "SUPERSEDED" },
    };
    expect(await superseded.run()).toBe("skipped");
    expect(superseded.builds.notDeployed).toBe("SUPERSEDED");
  });

  it("retries while the registry is unreachable, then records it", async () => {
    const t = setup();
    t.registry.error = new RegistryUnavailableError("down");

    expect(await t.run()).toBe("retry-scheduled");
    expect(t.jobs.events.at(-1)).toMatchObject({
      type: "retry",
      errorCode: "REGISTRY_UNAVAILABLE",
    });
    expect(t.builds.notDeployed).toBeUndefined();

    expect(await t.run(makeBuildJob({ attemptCount: 5 }))).toBe("failed");
    expect(t.builds.notDeployed).toBe("REGISTRY_UNAVAILABLE");
  });

  it("gives up on a reclaimed job with no attempts left, keeping the last code", async () => {
    const t = setup();
    const job = makeBuildJob({ attemptCount: 6, lastErrorCode: "REGISTRY_UNAVAILABLE" });

    expect(await t.run(job)).toBe("failed");
    expect(t.builds.notDeployed).toBe("REGISTRY_UNAVAILABLE");
    expect(t.registry.requests).toEqual([]);

    const other = setup();
    await other.run(makeBuildJob({ attemptCount: 6, lastErrorCode: "K8S_UNAVAILABLE" }));
    expect(other.builds.notDeployed).toBe("INTERNAL_ERROR");
  });

  it("writes nothing once the lease is lost", async () => {
    const t = setup();
    t.jobs.leaseLost = true;

    expect(await t.run()).toBe("lease-lost");
    expect(t.builds.queued).toEqual([]);
    expect(t.builds.notDeployed).toBeUndefined();
  });
});
