import { encryptSecret, parseKeyring, type Keyring } from "@minipaas/secrets";
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createDeploymentProcessor } from "../../src/services/deployment-processor.service.js";
import type { DeploymentContext } from "../../src/types/deployment.types.js";
import type { DeployJob } from "../../src/types/job.types.js";
import type { RolloutObservation } from "../../src/types/rollout.types.js";
import {
  FakeDeploymentRepository,
  FakeGateway,
  FakeJobRepository,
  fakeClock,
} from "../helpers/fakes.js";
import {
  makeContext,
  makeDeploymentObs,
  makeJob,
  progressingObservation,
  readyObservation,
  silentLogger,
} from "../helpers/fixtures.js";

const ROLLOUT_TIMEOUT_MS = 60_000;

function setup(
  options: {
    context?: DeploymentContext | null;
    observations?: RolloutObservation[];
    envKeyring?: Keyring | null;
  } = {},
) {
  const jobs = new FakeJobRepository();
  const deployments = new FakeDeploymentRepository(
    options.context === undefined ? makeContext() : options.context,
    jobs,
  );
  const gateway = new FakeGateway(options.observations ?? [readyObservation()]);
  const clock = fakeClock();
  const processor = createDeploymentProcessor({
    jobs,
    deployments,
    gateway,
    logger: silentLogger,
    leaseMs: 30_000,
    rolloutTimeoutMs: ROLLOUT_TIMEOUT_MS,
    rolloutPollIntervalMs: 2_000,
    now: clock.now,
    sleep: clock.sleep,
    envKeyring: options.envKeyring ?? null,
    projectQuota: { cpuMillicores: 1500, memoryMiB: 3072, pods: 7 },
  });
  const run = (job: DeployJob = makeJob(), signal = new AbortController().signal) =>
    processor.process(job, signal);
  return { jobs, deployments, gateway, clock, run };
}

const httpError = (code: number) => Object.assign(new Error(`HTTP ${code}`), { code });
const networkError = () =>
  Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });

describe("deployment processor", () => {
  it("applies, waits for the rollout, and marks the deployment READY", async () => {
    const t = setup({
      observations: [progressingObservation(), progressingObservation(), readyObservation()],
    });

    expect(await t.run()).toBe("ready");
    expect(t.deployments.statuses).toEqual(["APPLYING", "READY"]);
    expect(t.gateway.applied).toHaveLength(1);
    expect(t.gateway.applied[0]?.deployment.metadata?.namespace).toBe("mp-0197a0000000");
    expect(t.gateway.applied[0]?.resourceQuota.spec?.hard?.["limits.cpu"]).toBe("1500m");
    // Lease renewed while waiting.
    expect(t.jobs.events.filter((e) => e.type === "renew").length).toBeGreaterThanOrEqual(2);
  });

  it("marks FAILED with IMAGE_PULL_FAILED when the image can't be pulled", async () => {
    const t = setup({
      observations: [progressingObservation({ waitingReasons: ["ImagePullBackOff"] })],
    });

    expect(await t.run()).toBe("failed");
    expect(t.deployments.statuses).toEqual(["APPLYING", "FAILED"]);
    expect(t.deployments.failure?.code).toBe("IMAGE_PULL_FAILED");
  });

  it("times out with ROLLOUT_TIMEOUT when the app never becomes ready", async () => {
    const t = setup({ observations: [progressingObservation()] });

    expect(await t.run()).toBe("failed");
    expect(t.deployments.failure?.code).toBe("ROLLOUT_TIMEOUT");
    expect(t.clock.now() - 1_000_000).toBeGreaterThanOrEqual(ROLLOUT_TIMEOUT_MS);
  });

  it("mentions crashes in the timeout message when the container is crash-looping", async () => {
    const t = setup({
      observations: [progressingObservation({ waitingReasons: ["CrashLoopBackOff"] })],
    });

    await t.run();
    expect(t.deployments.failure?.safeMessage).toMatch(/crashing/);
  });

  it("fails with QUOTA_EXCEEDED when the quota still refuses pods at the timeout", async () => {
    const t = setup({
      observations: [
        { deployment: makeDeploymentObs({ readyReplicas: 0, quotaExceeded: true }), pods: [] },
      ],
    });

    expect(await t.run()).toBe("failed");
    expect(t.deployments.failure).toMatchObject({ code: "QUOTA_EXCEEDED", retryable: false });
  });

  it("schedules a retry with backoff on a transient cluster error", async () => {
    const t = setup();
    t.gateway.applyError = networkError();

    expect(await t.run(makeJob({ attemptCount: 2 }))).toBe("retry-scheduled");
    const retry = t.jobs.events.find((e) => e.type === "retry");
    expect(retry).toMatchObject({ errorCode: "K8S_UNAVAILABLE" });
    // attempt 2 -> 10s backoff
    expect(retry?.type === "retry" && retry.nextAttemptAt.getTime() - t.clock.now()).toBe(10_000);
    expect(t.deployments.statuses).toEqual(["APPLYING"]);
  });

  it("marks FAILED when a transient error happens on the last attempt", async () => {
    const t = setup();
    t.gateway.observeError = httpError(503);

    expect(await t.run(makeJob({ attemptCount: 5, maxAttempts: 5 }))).toBe("failed");
    expect(t.deployments.failure?.code).toBe("K8S_UNAVAILABLE");
  });

  it("fails fast without retrying when the cluster rejects the spec", async () => {
    const t = setup();
    t.gateway.applyError = httpError(422);

    expect(await t.run()).toBe("failed");
    expect(t.deployments.failure?.code).toBe("INVALID_SPEC");
    expect(t.jobs.events.some((e) => e.type === "retry")).toBe(false);
  });

  it("fails with INVALID_SPEC before touching the cluster when the snapshot is invalid", async () => {
    const t = setup({ context: makeContext({ cpuMillicores: 999_999 }) });

    expect(await t.run()).toBe("failed");
    expect(t.deployments.failure?.code).toBe("INVALID_SPEC");
    expect(t.gateway.applied).toHaveLength(0);
  });

  it("decrypts secret variables into the app's Secret", async () => {
    const keyring = parseKeyring(`k1:${randomBytes(32).toString("base64")}`);
    const ctx = makeContext();
    const encrypted = encryptSecret(keyring, `${ctx.applicationId}/TOKEN`, "s3cret");
    const t = setup({
      envKeyring: keyring,
      context: {
        ...ctx,
        envVars: [
          { name: "MODE", value: "prod" },
          { name: "TOKEN", encryptedValue: encrypted },
        ],
      },
    });

    expect(await t.run()).toBe("ready");
    const data = t.gateway.applied[0]?.envSecret.data ?? {};
    expect(Buffer.from(data.TOKEN!, "base64").toString()).toBe("s3cret");
    expect(Buffer.from(data.MODE!, "base64").toString()).toBe("prod");
  });

  it("fails with SECRETS_UNAVAILABLE, untouched cluster, when a secret can't be decrypted", async () => {
    const ctx = makeContext({ envVars: [{ name: "TOKEN", encryptedValue: "v1:k1:AAAA:BBBB" }] });
    for (const envKeyring of [null, parseKeyring(`k2:${randomBytes(32).toString("base64")}`)]) {
      const t = setup({ context: ctx, envKeyring });
      expect(await t.run()).toBe("failed");
      expect(t.deployments.failure?.code).toBe("SECRETS_UNAVAILABLE");
      expect(t.gateway.applied).toHaveLength(0);
      expect(t.jobs.events.some((e) => e.type === "retry")).toBe(false);
    }
  });

  it("skips a deployment that already finished (duplicate delivery)", async () => {
    const t = setup({ context: makeContext({ status: "READY" }) });

    expect(await t.run()).toBe("skipped");
    expect(t.jobs.events).toEqual([{ type: "complete" }]);
    expect(t.gateway.applied).toHaveLength(0);
  });

  it("marks FAILED when a reclaimed job has no attempts left", async () => {
    const t = setup();

    const job = makeJob({ attemptCount: 6, maxAttempts: 5, lastErrorCode: "K8S_UNAVAILABLE" });
    expect(await t.run(job)).toBe("failed");
    expect(t.deployments.failure).toEqual({
      code: "K8S_UNAVAILABLE",
      safeMessage: "Gave up after 5 attempts.",
    });
    expect(t.gateway.applied).toHaveLength(0);
  });

  it("stops without writing anything when the lease is lost", async () => {
    const t = setup({ observations: [progressingObservation()] });
    // Lose the lease once the rollout watch starts renewing it.
    const originalRenew = t.jobs.renewLease.bind(t.jobs);
    let renewals = 0;
    t.jobs.renewLease = async (job) => {
      renewals += 1;
      if (renewals > 1) t.jobs.leaseLost = true;
      return originalRenew(job);
    };

    expect(await t.run()).toBe("lease-lost");
    expect(t.deployments.statuses).toEqual(["APPLYING"]);
  });

  it("releases the job when the worker shuts down mid-rollout", async () => {
    const t = setup({ observations: [progressingObservation()] });
    const controller = new AbortController();
    controller.abort();

    expect(await t.run(makeJob(), controller.signal)).toBe("released");
    expect(t.jobs.events.at(-1)).toEqual({ type: "release" });
  });
});
