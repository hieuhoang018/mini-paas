import { describe, expect, it } from "vitest";
import { LeaseLostError } from "../../src/errors/lease-lost.error.js";
import { createDeletionRepository } from "../../src/repositories/deletion.repository.js";
import { createJobRepository } from "../../src/repositories/job.repository.js";
import type { ClaimedJob, DeleteJob } from "../../src/types/job.types.js";
import { isDeleteJob } from "../../src/utils/job-guards.js";
import { seedQueuedDeployment, useTestDatabase } from "../helpers/test-database.js";

const prisma = useTestDatabase();
const jobs = createJobRepository(prisma);
const deletions = createDeletionRepository(prisma);
const LEASE = 30_000;

function asDelete(job: ClaimedJob | null): DeleteJob {
  if (!job || !isDeleteJob(job)) throw new Error("expected a claimed delete job");
  return job;
}

/** Seeds an app with a finished deployment, then a claimed DELETE_APPLICATION job for it. */
async function claimAppDeletion() {
  const seeded = await seedQueuedDeployment(prisma);
  await prisma.job.update({ where: { id: seeded.job.id }, data: { status: "DONE" } });
  await prisma.application.update({ where: { id: seeded.app.id }, data: { status: "DELETING" } });
  await prisma.job.create({
    data: {
      kind: "DELETE_APPLICATION",
      projectId: seeded.project.id,
      applicationId: seeded.app.id,
      namespace: seeded.project.namespaceName,
    },
  });
  return { ...seeded, claimed: asDelete(await jobs.claimNext("w1", LEASE)) };
}

describe("deletion repository", () => {
  it("removes the app with its deployments and keeps the delete job as DONE", async () => {
    const { app, claimed } = await claimAppDeletion();
    if (claimed.kind !== "DELETE_APPLICATION") throw new Error("wrong kind");

    await deletions.finishApplicationDeletion(claimed);
    expect(await prisma.application.findUnique({ where: { id: app.id } })).toBeNull();
    expect(await prisma.deployment.count()).toBe(0);
    expect(await prisma.job.findUniqueOrThrow({ where: { id: claimed.id } })).toMatchObject({
      status: "DONE",
    });
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      {
        action: "application.deleted",
        actorId: null,
        applicationId: app.id,
        metadata: { slug: app.slug },
      },
    ]);
  });

  it("removes an empty project", async () => {
    const { project, claimed } = await claimAppDeletion();
    if (claimed.kind !== "DELETE_APPLICATION") throw new Error("wrong kind");
    await deletions.finishApplicationDeletion(claimed);

    await prisma.project.update({ where: { id: project.id }, data: { status: "DELETING" } });
    await prisma.job.create({
      data: { kind: "DELETE_PROJECT", projectId: project.id, namespace: project.namespaceName },
    });
    const projectJob = asDelete(await jobs.claimNext("w1", LEASE));
    if (projectJob.kind !== "DELETE_PROJECT") throw new Error("wrong kind");

    await deletions.finishProjectDeletion(projectJob);
    expect(await prisma.project.findUnique({ where: { id: project.id } })).toBeNull();
    expect(
      await prisma.auditEvent.findFirst({ where: { action: "project.deleted" } }),
    ).toMatchObject({ projectId: project.id, metadata: { slug: project.slug } });
  });

  it("records a failure and leaves the app DELETING", async () => {
    const { app, claimed } = await claimAppDeletion();

    await deletions.markFailed(claimed, { code: "K8S_UNAVAILABLE" });
    expect(await prisma.job.findUniqueOrThrow({ where: { id: claimed.id } })).toMatchObject({
      status: "FAILED",
      lastErrorCode: "K8S_UNAVAILABLE",
    });
    expect((await prisma.application.findUniqueOrThrow({ where: { id: app.id } })).status).toBe(
      "DELETING",
    );
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      { action: "application.deletion_failed", metadata: { errorCode: "K8S_UNAVAILABLE" } },
    ]);
  });

  it("writes nothing when the lease was taken over", async () => {
    const { app, claimed } = await claimAppDeletion();
    if (claimed.kind !== "DELETE_APPLICATION") throw new Error("wrong kind");
    await prisma.job.update({
      where: { id: claimed.id },
      data: { lockedUntil: new Date(Date.now() - 1_000) },
    });
    await jobs.claimNext("w2", LEASE);

    await expect(deletions.finishApplicationDeletion(claimed)).rejects.toBeInstanceOf(
      LeaseLostError,
    );
    expect(await prisma.application.findUnique({ where: { id: app.id } })).not.toBeNull();
  });
});
