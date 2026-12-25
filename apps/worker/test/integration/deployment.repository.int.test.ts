import { describe, expect, it } from "vitest";
import { LeaseLostError } from "../../src/errors/lease-lost.error.js";
import { createDeploymentRepository } from "../../src/repositories/deployment.repository.js";
import { createJobRepository } from "../../src/repositories/job.repository.js";
import type { ClaimedJob, DeployJob } from "../../src/types/job.types.js";
import { isDeployJob } from "../../src/utils/job-guards.js";
import { seedQueuedDeployment, useTestDatabase } from "../helpers/test-database.js";

const prisma = useTestDatabase();
const jobs = createJobRepository(prisma);
const deployments = createDeploymentRepository(prisma);
const LEASE = 30_000;

function asDeploy(job: ClaimedJob | null): DeployJob {
  if (!job || !isDeployJob(job)) throw new Error("expected a claimed DEPLOY job");
  return job;
}

async function claimSeeded() {
  const seeded = await seedQueuedDeployment(prisma);
  const job = asDeploy(await jobs.claimNext("w1", LEASE));
  return { ...seeded, claimed: job };
}

const load = (id: string) =>
  prisma.deployment.findUniqueOrThrow({ where: { id }, include: { application: true, job: true } });

describe("deployment repository", () => {
  it("loads the snapshot together with the project's namespace and the app's hostname", async () => {
    const { deployment, project, app } = await seedQueuedDeployment(prisma);

    expect(await deployments.loadContext(deployment.id)).toEqual({
      deploymentId: deployment.id,
      status: "QUEUED",
      projectId: project.id,
      namespace: project.namespaceName,
      applicationId: app.id,
      hostname: app.hostname,
      image: "nginx:1.28-alpine",
      containerPort: 80,
      cpuMillicores: 100,
      memoryMiB: 128,
      replicas: 1,
      healthCheckPath: null,
      envVars: [],
    });
  });

  it("loads the variable snapshot as stored, secrets still encrypted", async () => {
    const { deployment } = await seedQueuedDeployment(prisma);
    const envVars = [
      { name: "A", value: "1" },
      { name: "B", encryptedValue: "v1:k1:aaaa:bbbb" },
    ];
    await prisma.deployment.update({ where: { id: deployment.id }, data: { envVars } });
    expect((await deployments.loadContext(deployment.id))?.envVars).toEqual(envVars);
  });

  it("moves QUEUED -> APPLYING -> READY and marks the app RUNNING", async () => {
    const { deployment, claimed } = await claimSeeded();

    await deployments.markApplying(claimed);
    const applying = await load(deployment.id);
    expect(applying.status).toBe("APPLYING");
    expect(applying.startedAt).not.toBeNull();

    await deployments.markReady(claimed);
    const ready = await load(deployment.id);
    expect(ready.status).toBe("READY");
    expect(ready.finishedAt).not.toBeNull();
    expect(ready.application.status).toBe("RUNNING");
    expect(ready.job?.status).toBe("DONE");
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      {
        action: "deployment.ready",
        actorId: null,
        applicationId: ready.applicationId,
        deploymentId: deployment.id,
        metadata: { image: "nginx:1.28-alpine" },
      },
    ]);
  });

  it("keeps the first startedAt across retries", async () => {
    const { deployment, claimed } = await claimSeeded();
    await deployments.markApplying(claimed);
    const first = (await load(deployment.id)).startedAt;

    await jobs.scheduleRetry(claimed, new Date(Date.now() - 1), "K8S_UNAVAILABLE");
    const again = asDeploy(await jobs.claimNext("w1", LEASE));
    await deployments.markApplying(again);
    expect((await load(deployment.id)).startedAt).toEqual(first);
  });

  it("records a failure with its safe message and marks the app FAILED", async () => {
    const { deployment, claimed } = await claimSeeded();

    await deployments.markFailed(claimed, {
      code: "IMAGE_PULL_FAILED",
      safeMessage: "The image could not be pulled.",
    });
    const failed = await load(deployment.id);
    expect(failed).toMatchObject({
      status: "FAILED",
      errorCode: "IMAGE_PULL_FAILED",
      safeErrorMessage: "The image could not be pulled.",
    });
    expect(failed.application.status).toBe("FAILED");
    expect(failed.job).toMatchObject({ status: "FAILED", lastErrorCode: "IMAGE_PULL_FAILED" });
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      { action: "deployment.failed", metadata: { errorCode: "IMAGE_PULL_FAILED" } },
    ]);
  });

  it("keeps the app RUNNING when an earlier deployment is still serving", async () => {
    const { deployment, claimed, app, user } = await claimSeeded();
    await deployments.markReady(claimed);

    const second = await prisma.deployment.create({
      data: {
        applicationId: app.id,
        requestedById: user.id,
        image: "ghcr.io/example/missing:1",
        containerPort: 80,
        cpuMillicores: 100,
        memoryMiB: 128,
        replicas: 1,
        job: { create: {} },
      },
    });
    const secondJob = asDeploy(await jobs.claimNext("w1", LEASE));
    expect(secondJob.deploymentId).toBe(second.id);

    await deployments.markFailed(secondJob, { code: "IMAGE_PULL_FAILED", safeMessage: "x" });
    expect((await load(deployment.id)).application.status).toBe("RUNNING");
    expect((await load(second.id)).status).toBe("FAILED");
  });

  it("rolls back and writes nothing when the lease was taken over", async () => {
    const { deployment, claimed } = await claimSeeded();
    await prisma.job.update({
      where: { id: claimed.id },
      data: { lockedUntil: new Date(Date.now() - 1_000) },
    });
    await jobs.claimNext("w2", LEASE);

    await expect(deployments.markReady(claimed)).rejects.toBeInstanceOf(LeaseLostError);
    const row = await load(deployment.id);
    expect(row.status).toBe("QUEUED");
    expect(row.application.status).toBe("DEPLOYING");
    expect(await prisma.auditEvent.count()).toBe(0);
  });
});
