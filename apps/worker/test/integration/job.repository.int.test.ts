import { describe, expect, it } from "vitest";
import { LeaseLostError } from "../../src/errors/lease-lost.error.js";
import { createJobRepository } from "../../src/repositories/job.repository.js";
import { seedQueuedDeployment, useTestDatabase } from "../helpers/test-database.js";

const prisma = useTestDatabase();
const jobs = createJobRepository(prisma);
const LEASE = 30_000;

describe("job repository", () => {
  it("claims a due job, locks it, and counts the attempt", async () => {
    const { job, deployment } = await seedQueuedDeployment(prisma);

    const claimed = await jobs.claimNext("w1", LEASE);
    expect(claimed).toMatchObject({
      id: job.id,
      kind: "DEPLOY",
      deploymentId: deployment.id,
      projectId: null,
      attemptCount: 1,
      maxAttempts: 5,
      lockedBy: "w1",
    });

    const row = await prisma.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(row.status).toBe("CLAIMED");
    expect(row.lockedBy).toBe("w1");
    expect(row.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    expect(await jobs.claimNext("w2", LEASE)).toBeNull();
  });

  it("doesn't claim a job before its nextAttemptAt", async () => {
    const { job } = await seedQueuedDeployment(prisma);
    await prisma.job.update({
      where: { id: job.id },
      data: { nextAttemptAt: new Date(Date.now() + 60_000) },
    });
    expect(await jobs.claimNext("w1", LEASE)).toBeNull();
  });

  it("gives concurrent workers different jobs (SKIP LOCKED)", async () => {
    await Promise.all(Array.from({ length: 3 }, () => seedQueuedDeployment(prisma)));

    const claims = await Promise.all(
      ["w1", "w2", "w3", "w4", "w5"].map((w) => jobs.claimNext(w, LEASE)),
    );
    const ids = claims.flatMap((c) => (c ? [c.id] : []));
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
  });

  it("lets another worker reclaim a job whose lease expired", async () => {
    await seedQueuedDeployment(prisma);
    const first = await jobs.claimNext("w1", LEASE);
    await prisma.job.update({
      where: { id: first!.id },
      data: { lockedUntil: new Date(Date.now() - 1_000) },
    });

    const second = await jobs.claimNext("w2", LEASE);
    expect(second).toMatchObject({ id: first!.id, attemptCount: 2, lockedBy: "w2" });

    // The old owner is fenced out.
    await expect(jobs.renewLease(first!, LEASE)).rejects.toBeInstanceOf(LeaseLostError);
    await expect(jobs.complete(first!)).rejects.toBeInstanceOf(LeaseLostError);
    await expect(jobs.renewLease(second!, LEASE)).resolves.toBeUndefined();
  });

  it("schedules a retry: unlocked, delayed, error code recorded", async () => {
    await seedQueuedDeployment(prisma);
    const claimed = (await jobs.claimNext("w1", LEASE))!;
    const later = new Date(Date.now() + 60_000);

    await jobs.scheduleRetry(claimed, later, "K8S_UNAVAILABLE");
    const row = await prisma.job.findUniqueOrThrow({ where: { id: claimed.id } });
    expect(row).toMatchObject({
      status: "PENDING",
      lockedBy: null,
      lockedUntil: null,
      lastErrorCode: "K8S_UNAVAILABLE",
      attemptCount: 1,
    });
    expect(row.nextAttemptAt.getTime()).toBe(later.getTime());
    expect(await jobs.claimNext("w1", LEASE)).toBeNull();
  });

  it("carries the last error code into the next claim", async () => {
    await seedQueuedDeployment(prisma);
    const claimed = (await jobs.claimNext("w1", LEASE))!;
    await jobs.scheduleRetry(claimed, new Date(Date.now() - 1), "K8S_UNAVAILABLE");

    expect(await jobs.claimNext("w1", LEASE)).toMatchObject({
      attemptCount: 2,
      lastErrorCode: "K8S_UNAVAILABLE",
    });
  });

  it("releases a job on shutdown without using up the attempt", async () => {
    await seedQueuedDeployment(prisma);
    const claimed = (await jobs.claimNext("w1", LEASE))!;

    await jobs.release(claimed);
    expect(await jobs.claimNext("w2", LEASE)).toMatchObject({ id: claimed.id, attemptCount: 1 });
  });

  it("claims delete jobs with their target snapshot", async () => {
    const { project, app } = await seedQueuedDeployment(prisma);
    await prisma.job.deleteMany();
    const job = await prisma.job.create({
      data: {
        kind: "DELETE_APPLICATION",
        projectId: project.id,
        applicationId: app.id,
        namespace: project.namespaceName,
      },
    });

    expect(await jobs.claimNext("w1", LEASE)).toMatchObject({
      id: job.id,
      kind: "DELETE_APPLICATION",
      deploymentId: null,
      projectId: project.id,
      applicationId: app.id,
      namespace: project.namespaceName,
    });
  });

  it("fails a job without touching anything else", async () => {
    await seedQueuedDeployment(prisma);
    const claimed = (await jobs.claimNext("w1", LEASE))!;

    await jobs.fail(claimed, "INTERNAL_ERROR");
    const row = await prisma.job.findUniqueOrThrow({ where: { id: claimed.id } });
    expect(row).toMatchObject({ status: "FAILED", lastErrorCode: "INTERNAL_ERROR" });
  });
});
