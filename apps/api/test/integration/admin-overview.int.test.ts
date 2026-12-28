import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../../src/types/user.types.js";
import { useIntegrationApp } from "../helpers/integration-app.js";

const ctx = useIntegrationApp();

async function seedApp(user: CurrentUser) {
  const api = ctx.as(user);
  const project = (
    await api({ method: "POST", url: "/api/v1/projects", payload: { name: "Shop" } })
  ).json();
  const app = (
    await api({
      method: "POST",
      url: `/api/v1/projects/${project.id}/applications`,
      payload: { name: "Web", image: "nginx:1.28-alpine", containerPort: 80 },
    })
  ).json();
  return { project, app };
}

/** A finished deployment queued `seconds` before it finished, a few minutes ago. */
async function finished(
  applicationId: string,
  requestedById: string,
  status: "READY" | "FAILED",
  seconds: number,
) {
  const finishedAt = new Date(Date.now() - 60_000);
  return ctx.prisma.deployment.create({
    data: {
      applicationId,
      requestedById,
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      status,
      ...(status === "FAILED" ? { errorCode: "IMAGE_PULL_FAILED" as const } : {}),
      createdAt: new Date(finishedAt.getTime() - seconds * 1000),
      finishedAt,
    },
  });
}

describe("admin overview API", () => {
  it("answers 403 to developers", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const res = await ctx.as(alice)({ method: "GET", url: "/api/v1/admin/overview" });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("ADMIN_ONLY");
  });

  it("summarizes apps, deployments, jobs, workers, and failures", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const admin = await ctx.createUser("admin@example.test", "ADMIN");
    const { app } = await seedApp(alice);
    await finished(app.id, alice.id, "READY", 20);
    await finished(app.id, alice.id, "READY", 30);
    await finished(app.id, alice.id, "READY", 40);
    const failure = await finished(app.id, alice.id, "FAILED", 15);
    // A queued deploy: one pending job.
    await ctx.as(alice)({ method: "POST", url: `/api/v1/applications/${app.id}/deployments` });
    await ctx.prisma.workerHeartbeat.create({
      data: { workerId: "w1", startedAt: new Date(), lastSeenAt: new Date(), clusterOk: true },
    });

    const res = await ctx.as(admin)({ method: "GET", url: "/api/v1/admin/overview" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.projects).toBe(1);
    expect(body.apps).toEqual({ total: 1, running: 0, failed: 0, deploying: 1 });
    expect(body.deployments).toMatchObject({
      days: 14,
      ready: 3,
      failed: 1,
      successRate: 0.75,
      medianDurationMs: 30_000,
    });
    expect(body.deployments.daily).toHaveLength(14);
    expect(body.jobs).toMatchObject({ pending: 1, running: 0 });
    expect(body.workers).toEqual([
      expect.objectContaining({ id: "w1", online: true, clusterOk: true }),
    ]);
    expect(body.recentJobs[0]).toMatchObject({
      kind: "DEPLOY",
      status: "PENDING",
      projectName: "Shop",
      applicationName: "Web",
      applicationId: app.id,
    });
    expect(body.recentFailures).toEqual([
      {
        deploymentId: failure.id,
        applicationId: app.id,
        applicationName: "Web",
        projectName: "Shop",
        errorCode: "IMAGE_PULL_FAILED",
        finishedAt: failure.finishedAt!.toISOString(),
      },
    ]);
  });

  it("returns the duration on deployments", async () => {
    const alice = await ctx.createUser("alice@example.test");
    const { app } = await seedApp(alice);
    const d = await finished(app.id, alice.id, "READY", 34);
    const res = await ctx.as(alice)({ method: "GET", url: `/api/v1/deployments/${d.id}` });
    expect(res.json().durationMs).toBe(34_000);
  });
});
