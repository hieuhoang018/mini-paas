import { describe, expect, it } from "vitest";
import { MAX_LOG_BYTES, MAX_LOG_PODS } from "../../src/constants/logs.js";
import { createLogService } from "../../src/services/log.service.js";
import { FakeClusterReader, makePod } from "../helpers/fake-cluster.js";
import { fakeApplicationRepository, fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeApplication, makeProject } from "../helpers/fixtures.js";

const project = makeProject();
const app = makeApplication({ projectId: project.id });
const query = { tail: 200, previous: false };

function setup(cluster: FakeClusterReader | null = new FakeClusterReader()) {
  const service = createLogService({
    projects: fakeProjectRepository([project]).repo,
    applications: fakeApplicationRepository([{ app, ownerId: ALICE.id }]).repo,
    cluster: cluster ?? undefined,
  });
  return { service, cluster };
}

const status = (code: number) => Object.assign(new Error(`HTTP ${code}`), { code });

describe("log service", () => {
  it("reads the app's pods in its project namespace, newest pod first", async () => {
    const cluster = new FakeClusterReader(
      [
        makePod({ name: "old", createdAt: "2026-11-28T09:00:00.000Z" }),
        makePod({ name: "new", createdAt: "2026-11-28T10:00:00.000Z" }),
      ],
      new Map([
        ["old", "a\nb\n"],
        ["new", "c\n"],
      ]),
    );
    const { service } = setup(cluster);

    const result = await service.getAppLogs(ALICE, app.id, query);
    expect(result.pods.map((p) => [p.pod, p.lines])).toEqual([
      ["new", ["c"]],
      ["old", ["a", "b"]],
    ]);
    expect(cluster.listCalls).toEqual([
      { namespace: project.namespaceName, applicationId: app.id },
    ]);
  });

  it("passes the tail, byte cap, container, and previous flag to the cluster", async () => {
    const cluster = new FakeClusterReader([makePod({ name: "p" })]);
    const { service } = setup(cluster);

    await service.getAppLogs(ALICE, app.id, { tail: 50, previous: true });
    expect(cluster.logCalls[0]?.options).toEqual({
      container: "app",
      tailLines: 50,
      limitBytes: MAX_LOG_BYTES,
      previous: true,
    });
  });

  it("reads at most MAX_LOG_PODS pods", async () => {
    const pods = Array.from({ length: 6 }, (_, i) => makePod({ name: `p${i}` }));
    const cluster = new FakeClusterReader(pods);
    const { service } = setup(cluster);

    expect((await service.getAppLogs(ALICE, app.id, query)).pods).toHaveLength(MAX_LOG_PODS);
  });

  it("marks output cut by the byte cap as truncated", async () => {
    const big = `partial\n${"x".repeat(MAX_LOG_BYTES)}`;
    const cluster = new FakeClusterReader([makePod({ name: "p" })], new Map([["p", big]]));
    const { service } = setup(cluster);

    const [pod] = (await service.getAppLogs(ALICE, app.id, query)).pods;
    expect(pod?.truncated).toBe(true);
    expect(pod?.lines[0]).not.toBe("partial");
  });

  it("returns empty lines for a container with no logs yet", async () => {
    const { service } = setup(new FakeClusterReader([makePod({ name: "p" })]));
    expect((await service.getAppLogs(ALICE, app.id, query)).pods[0]?.lines).toEqual([]);
  });

  it("skips a pod that disappeared between listing and reading", async () => {
    const cluster = new FakeClusterReader([makePod({ name: "gone" }), makePod({ name: "here" })]);
    cluster.logErrors.set("gone", status(404));
    const { service } = setup(cluster);

    expect((await service.getAppLogs(ALICE, app.id, query)).pods.map((p) => p.pod)).toEqual([
      "here",
    ]);
  });

  it("returns 404 for another user's app without touching the cluster", async () => {
    const { service, cluster } = setup();
    await expect(service.getAppLogs(BOB, app.id, query)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(cluster?.listCalls).toEqual([]);
  });

  it("returns 503 CLUSTER_UNAVAILABLE without cluster access", async () => {
    const { service } = setup(null);
    await expect(service.getAppLogs(ALICE, app.id, query)).rejects.toMatchObject({
      statusCode: 503,
      code: "CLUSTER_UNAVAILABLE",
    });
  });

  it.each([
    [
      "a network error",
      Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }),
    ],
    ["a 503", status(503)],
  ])("returns 503 CLUSTER_UNAVAILABLE on %s", async (_label, error) => {
    const cluster = new FakeClusterReader();
    cluster.listError = error;
    const { service } = setup(cluster);
    await expect(service.getAppLogs(ALICE, app.id, query)).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it("lets unexpected cluster errors through (they become a logged 500)", async () => {
    const cluster = new FakeClusterReader();
    cluster.listError = status(403);
    const { service } = setup(cluster);
    await expect(service.getAppLogs(ALICE, app.id, query)).rejects.toMatchObject({ code: 403 });
  });
});
