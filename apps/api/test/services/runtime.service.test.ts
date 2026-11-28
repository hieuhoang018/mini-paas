import { describe, expect, it } from "vitest";
import { createRuntimeService } from "../../src/services/runtime.service.js";
import { FakeClusterReader, makePod } from "../helpers/fake-cluster.js";
import { fakeApplicationRepository, fakeProjectRepository } from "../helpers/fake-repositories.js";
import { ALICE, BOB, makeApplication, makeProject } from "../helpers/fixtures.js";

const project = makeProject();
const app = makeApplication({ projectId: project.id, replicas: 1 });
const NOW = new Date("2026-11-28T12:00:00.000Z");

function setup(cluster: FakeClusterReader | null = new FakeClusterReader()) {
  const service = createRuntimeService({
    projects: fakeProjectRepository([project]).repo,
    applications: fakeApplicationRepository([{ app, ownerId: ALICE.id }]).repo,
    cluster: cluster ?? undefined,
    now: () => NOW,
  });
  return { service, cluster };
}

describe("runtime service", () => {
  it("reports live pods, newest first, and how many are ready", async () => {
    const cluster = new FakeClusterReader([
      makePod({ name: "old", ready: true, createdAt: "2026-11-28T09:00:00.000Z" }),
      makePod({
        name: "new",
        ready: false,
        reason: "CrashLoopBackOff",
        restartCount: 4,
        createdAt: "2026-11-28T10:00:00.000Z",
      }),
    ]);
    const { service } = setup(cluster);

    const runtime = await service.getAppRuntime(ALICE, app.id);
    expect(runtime).toMatchObject({
      applicationId: app.id,
      desiredReplicas: 1,
      readyReplicas: 1,
      observedAt: NOW.toISOString(),
    });
    expect(runtime.pods.map((p) => [p.name, p.reason])).toEqual([
      ["new", "CrashLoopBackOff"],
      ["old", null],
    ]);
    expect(cluster.listCalls).toEqual([
      { namespace: project.namespaceName, applicationId: app.id },
    ]);
  });

  it("reports no pods for an app that isn't running", async () => {
    const { service } = setup();
    expect(await service.getAppRuntime(ALICE, app.id)).toMatchObject({
      readyReplicas: 0,
      pods: [],
    });
  });

  it("returns 404 for another user's app without calling the cluster", async () => {
    const { service, cluster } = setup();
    await expect(service.getAppRuntime(BOB, app.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(cluster?.listCalls).toEqual([]);
  });

  it("returns 503 without cluster access or when the cluster is down", async () => {
    await expect(setup(null).service.getAppRuntime(ALICE, app.id)).rejects.toMatchObject({
      statusCode: 503,
      code: "CLUSTER_UNAVAILABLE",
    });

    const down = new FakeClusterReader();
    down.listError = Object.assign(new Error("HTTP 503"), { code: 503 });
    await expect(setup(down).service.getAppRuntime(ALICE, app.id)).rejects.toMatchObject({
      statusCode: 503,
    });
  });
});
