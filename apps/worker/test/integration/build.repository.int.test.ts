import { describe, expect, it } from "vitest";
import { LeaseLostError } from "../../src/errors/lease-lost.error.js";
import { createBuildRepository } from "../../src/repositories/build.repository.js";
import { createJobRepository } from "../../src/repositories/job.repository.js";
import type { ClaimedJob, DeployBuildJob } from "../../src/types/job.types.js";
import { isDeployBuildJob, isDeployJob } from "../../src/utils/job-guards.js";
import { seedGithubApp, seedSucceededBuild, useTestDatabase } from "../helpers/test-database.js";

const prisma = useTestDatabase();
const jobs = createJobRepository(prisma);
const builds = createBuildRepository(prisma);
const LEASE = 30_000;
const DIGEST = `sha256:${"c".repeat(64)}`;
const IMAGE = `ghcr.io/octo/app@${DIGEST}`;

function asBuildJob(job: ClaimedJob | null): DeployBuildJob {
  if (!job || !isDeployBuildJob(job)) throw new Error("expected a claimed DEPLOY_BUILD job");
  return job;
}

const claim = async () => asBuildJob(await jobs.claimNext("w1", LEASE));

describe("build repository", () => {
  it("claims DEPLOY_BUILD jobs with their build id", async () => {
    const { app } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);

    const job = await claim();
    expect(job).toMatchObject({ kind: "DEPLOY_BUILD", buildId: build.id, deploymentId: null });
  });

  it("loads the build with its app's state", async () => {
    const { app } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);

    expect(await builds.loadContext(build.id)).toEqual({
      buildId: build.id,
      status: "SUCCEEDED",
      commitSha: build.commitSha,
      deploymentId: null,
      deployErrorCode: null,
      applicationId: app.id,
      applicationStatus: "NOT_DEPLOYED",
      sourceType: "GITHUB",
      imageReference: "ghcr.io/octo/app",
      newerBuildDeployed: false,
    });
  });

  it("queues a GITHUB_BUILD deployment from the app's settings and completes the job", async () => {
    const { app, user } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);
    await prisma.appEnvVar.createMany({
      data: [
        { applicationId: app.id, name: "MODE", secret: false, value: "prod" },
        { applicationId: app.id, name: "TOKEN", secret: true, encryptedValue: "v1:k1:aaaa:bbbb" },
      ],
    });
    const job = await claim();

    const result = await builds.queueDeployment(job, { image: IMAGE, digest: DIGEST });
    expect(result.status).toBe("queued");

    const saved = await prisma.build.findUniqueOrThrow({
      where: { id: build.id },
      include: { deployment: { include: { job: true } }, job: true },
    });
    expect(saved).toMatchObject({ imageDigest: DIGEST, deployErrorCode: null });
    expect(saved.job?.status).toBe("DONE");
    expect(saved.deployment).toMatchObject({
      image: IMAGE,
      trigger: "GITHUB_BUILD",
      commitSha: build.commitSha,
      requestedById: user.id,
      containerPort: 8080,
      cpuMillicores: 200,
      memoryMiB: 256,
      replicas: 2,
      healthCheckPath: "/healthz",
      status: "QUEUED",
      // A build's deployment carries the app's variables like a manual one.
      envVars: [
        { name: "MODE", value: "prod" },
        { name: "TOKEN", encryptedValue: "v1:k1:aaaa:bbbb" },
      ],
    });
    expect(saved.deployment?.job).toMatchObject({ kind: "DEPLOY", status: "PENDING" });

    const appAfter = await prisma.application.findUniqueOrThrow({ where: { id: app.id } });
    // The app keeps its tagless repository; only the deployment is pinned.
    expect(appAfter).toMatchObject({ status: "DEPLOYING", imageReference: "ghcr.io/octo/app" });
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      {
        action: "deployment.queued",
        actorId: null,
        metadata: { image: IMAGE, commitSha: build.commitSha, buildId: build.id },
      },
    ]);

    // The new DEPLOY job is what the normal deploy path picks up next.
    const next = await jobs.claimNext("w1", LEASE);
    expect(next && isDeployJob(next) && next.deploymentId).toBe(saved.deploymentId);
  });

  it("answers busy while the app has a deployment in progress, and changes nothing", async () => {
    const { app, user } = await seedGithubApp(prisma);
    await prisma.deployment.create({
      data: {
        applicationId: app.id,
        requestedById: user.id,
        image: IMAGE,
        containerPort: 8080,
        cpuMillicores: 200,
        memoryMiB: 256,
        replicas: 1,
        status: "APPLYING",
      },
    });
    const { build } = await seedSucceededBuild(prisma, app);
    const job = await claim();

    expect(await builds.queueDeployment(job, { image: IMAGE, digest: DIGEST })).toEqual({
      status: "busy",
    });
    expect(await prisma.deployment.count()).toBe(1);
    const saved = await prisma.build.findUniqueOrThrow({ where: { id: build.id } });
    expect(saved).toMatchObject({ deploymentId: null, imageDigest: null });

    // Released for later without using up the attempt.
    await jobs.release(job, new Date(Date.now() + 60_000));
    const after = await prisma.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(after).toMatchObject({ status: "PENDING", attemptCount: 0, lockedBy: null });
    expect(await jobs.claimNext("w1", LEASE)).toBeNull();
  });

  it("re-checks under the lock: an older build is superseded by a deployed newer one", async () => {
    const { app } = await seedGithubApp(prisma);
    const older = await seedSucceededBuild(prisma, app, 1);
    const newer = await seedSucceededBuild(prisma, app, 2);

    // Claimed in order: the older build's job first.
    const olderJob = await claim();
    const newerJob = await claim();
    expect([olderJob.buildId, newerJob.buildId]).toEqual([older.build.id, newer.build.id]);

    expect((await builds.queueDeployment(newerJob, { image: IMAGE, digest: DIGEST })).status).toBe(
      "queued",
    );
    expect((await builds.loadContext(older.build.id))?.newerBuildDeployed).toBe(true);
    expect(await builds.queueDeployment(olderJob, { image: IMAGE, digest: DIGEST })).toEqual({
      status: "blocked",
      blocker: { kind: "not_deployed", code: "SUPERSEDED" },
    });
    // A newer build is never superseded by an older one.
    expect((await builds.loadContext(newer.build.id))?.newerBuildDeployed).toBe(false);
  });

  it("doesn't deploy a build whose rollout wouldn't fit the project quota", async () => {
    const { app } = await seedGithubApp(prisma);
    await prisma.application.update({
      where: { id: app.id },
      data: { status: "RUNNING", cpuMillicores: 600 },
    });
    await seedSucceededBuild(prisma, app);
    const job = await claim();
    // Running pod (600m) plus the surge pod (600m) is over 1000m.
    const tight = createBuildRepository(prisma, { cpuMillicores: 1000, memoryMiB: 8192, pods: 20 });

    expect(await tight.queueDeployment(job, { image: IMAGE, digest: DIGEST })).toEqual({
      status: "blocked",
      blocker: { kind: "not_deployed", code: "PROJECT_QUOTA_EXCEEDED" },
    });
    expect(await prisma.deployment.count()).toBe(0);
  });

  it("refuses to queue for an app being deleted", async () => {
    const { app } = await seedGithubApp(prisma);
    await seedSucceededBuild(prisma, app);
    const job = await claim();
    await prisma.application.update({ where: { id: app.id }, data: { status: "DELETING" } });

    expect(await builds.queueDeployment(job, { image: IMAGE, digest: DIGEST })).toEqual({
      status: "blocked",
      blocker: { kind: "skip", reason: "app_deleting" },
    });
    expect(await prisma.deployment.count()).toBe(0);
  });

  it("records why a build wasn't deployed once, with an audit event", async () => {
    const { app } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);
    const job = await claim();

    await builds.markNotDeployed(job, "IMAGE_NOT_PUBLIC");
    const saved = await prisma.build.findUniqueOrThrow({
      where: { id: build.id },
      include: { job: true },
    });
    expect(saved.deployErrorCode).toBe("IMAGE_NOT_PUBLIC");
    expect(saved.job).toMatchObject({ status: "FAILED", lastErrorCode: "IMAGE_NOT_PUBLIC" });
    expect(await prisma.auditEvent.findMany()).toMatchObject([
      {
        action: "build.not_deployed",
        actorId: null,
        applicationId: app.id,
        projectId: app.projectId,
        metadata: { buildId: build.id, commitSha: build.commitSha, reason: "IMAGE_NOT_PUBLIC" },
      },
    ]);
  });

  it("ends a superseded build's job as DONE", async () => {
    const { app } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);
    const job = await claim();

    await builds.markNotDeployed(job, "SUPERSEDED");
    const saved = await prisma.job.findUniqueOrThrow({ where: { buildId: build.id } });
    expect(saved.status).toBe("DONE");
  });

  it("writes nothing for a worker that lost its lease", async () => {
    const { app } = await seedGithubApp(prisma);
    const { build } = await seedSucceededBuild(prisma, app);
    const job = await claim();
    const stale = { ...job, lockedBy: "someone-else" };

    await expect(
      builds.queueDeployment(stale, { image: IMAGE, digest: DIGEST }),
    ).rejects.toBeInstanceOf(LeaseLostError);
    await expect(builds.markNotDeployed(stale, "IMAGE_NOT_FOUND")).rejects.toBeInstanceOf(
      LeaseLostError,
    );
    expect(await prisma.deployment.count()).toBe(0);
    expect(await prisma.auditEvent.count()).toBe(0);
    const saved = await prisma.build.findUniqueOrThrow({ where: { id: build.id } });
    expect(saved).toMatchObject({ deploymentId: null, deployErrorCode: null, imageDigest: null });
  });

  it("queues one deployment when two workers race for builds of the same app", async () => {
    const { app } = await seedGithubApp(prisma);
    await seedSucceededBuild(prisma, app, 1);
    await seedSucceededBuild(prisma, app, 2);
    const first = await claim();
    const second = await claim();

    const results = await Promise.all([
      builds.queueDeployment(first, { image: IMAGE, digest: DIGEST }),
      builds.queueDeployment(second, { image: IMAGE, digest: DIGEST }),
    ]);
    expect(results.filter((r) => r.status === "queued")).toHaveLength(1);
    expect(await prisma.deployment.count()).toBe(1);
  });
});
