import {
  lockProjectFootprints,
  recordAuditEvent,
  snapshotEnvVars,
  type Prisma,
  type PrismaClient,
} from "@minipaas/db";
import { DEFAULT_PROJECT_QUOTA, rolloutShortfall, type ProjectQuota } from "@minipaas/kubernetes";
import type {
  BuildDeployContext,
  BuildDeployErrorCode,
  QueueBuildResult,
} from "../types/build.types.js";
import type { DeployBuildJob } from "../types/job.types.js";
import { buildDeployBlocker } from "../utils/build-deploy-blocker.js";
import { updateFencedJob } from "./job-fence.js";

export interface QueueBuildInput {
  /** The image to deploy, pinned to `digest`. */
  image: string;
  digest: string;
}

/** DB side of DEPLOY_BUILD jobs, each write in a transaction with a fenced job update. */
export interface BuildRepository {
  loadContext(buildId: string): Promise<BuildDeployContext | null>;
  /**
   * Under the app's row lock: checks the build again, refuses while the app has a QUEUED or
   * APPLYING deployment, then creates a GITHUB_BUILD deployment and its DEPLOY job from the
   * app's current settings, marks the app DEPLOYING, links the build, and completes the job.
   */
  queueDeployment(job: DeployBuildJob, input: QueueBuildInput): Promise<QueueBuildResult>;
  /**
   * Records why the build wasn't deployed (once) and audits it. The job ends DONE for
   * SUPERSEDED and FAILED otherwise.
   */
  markNotDeployed(job: DeployBuildJob, code: BuildDeployErrorCode): Promise<void>;
}

type Client = Prisma.TransactionClient | PrismaClient;

const ACTIVE_STATUSES = ["QUEUED", "APPLYING"] as const;

async function loadContext(client: Client, buildId: string): Promise<BuildDeployContext | null> {
  const build = await client.build.findUnique({
    where: { id: buildId },
    include: { application: true },
  });
  if (!build) return null;
  // "Newer" means created after this build (ties broken by id, which is a UUIDv7).
  const newerDeployed = await client.build.count({
    where: {
      applicationId: build.applicationId,
      deploymentId: { not: null },
      OR: [
        { createdAt: { gt: build.createdAt } },
        { createdAt: build.createdAt, id: { gt: build.id } },
      ],
    },
  });
  return {
    buildId: build.id,
    status: build.status,
    commitSha: build.commitSha,
    deploymentId: build.deploymentId,
    deployErrorCode: build.deployErrorCode,
    applicationId: build.applicationId,
    applicationStatus: build.application.status,
    sourceType: build.application.sourceType,
    imageReference: build.application.imageReference,
    newerBuildDeployed: newerDeployed > 0,
  };
}

async function appFootprint(tx: Prisma.TransactionClient, id: string) {
  return tx.application.findUniqueOrThrow({
    where: { id },
    select: { cpuMillicores: true, memoryMiB: true, replicas: true },
  });
}

export function createBuildRepository(
  prisma: PrismaClient,
  quota: ProjectQuota = DEFAULT_PROJECT_QUOTA,
): BuildRepository {
  return {
    loadContext: (buildId) => loadContext(prisma, buildId),

    queueDeployment: (job, { image, digest }) =>
      prisma.$transaction(async (tx): Promise<QueueBuildResult> => {
        // Same locks, in the same order (project, then app), as the API takes to queue or
        // delete, so checks and the insert can't interleave.
        const [build] = await tx.$queryRaw<Array<{ applicationId: string }>>`
          SELECT application_id::text AS "applicationId" FROM builds WHERE id = ${job.buildId}::uuid`;
        if (!build) return { status: "blocked", blocker: { kind: "done" } };
        const footprints = await lockProjectFootprints(tx, build.applicationId);
        await tx.$queryRaw`
          SELECT id FROM applications WHERE id = ${build.applicationId}::uuid FOR UPDATE`;
        const ctx = await loadContext(tx, job.buildId);
        if (!ctx || !footprints) return { status: "blocked", blocker: { kind: "done" } };
        const blocker = buildDeployBlocker(ctx);
        if (blocker) return { status: "blocked", blocker };

        const active = await tx.deployment.count({
          where: { applicationId: ctx.applicationId, status: { in: [...ACTIVE_STATUSES] } },
        });
        if (active > 0) return { status: "busy" };

        // Same settings as now, new image: it fits if the running app plus its surge pod fit.
        const { others, current } = footprints;
        const next = current ?? (await appFootprint(tx, ctx.applicationId));
        if (rolloutShortfall({ others, current, next }, quota)) {
          return {
            status: "blocked",
            blocker: { kind: "not_deployed", code: "PROJECT_QUOTA_EXCEEDED" },
          };
        }

        const app = await tx.application.update({
          where: { id: ctx.applicationId },
          data: { status: "DEPLOYING" },
          include: { project: { select: { ownerId: true } } },
        });
        const deployment = await tx.deployment.create({
          data: {
            applicationId: app.id,
            // The platform acted; the deployment is on behalf of the project's owner.
            requestedById: app.project.ownerId,
            image,
            containerPort: app.containerPort,
            cpuMillicores: app.cpuMillicores,
            memoryMiB: app.memoryMiB,
            replicas: app.replicas,
            healthCheckPath: app.healthCheckPath,
            envVars: await snapshotEnvVars(tx, app.id),
            trigger: "GITHUB_BUILD",
            commitSha: ctx.commitSha,
            job: { create: {} },
          },
        });
        await tx.build.update({
          where: { id: ctx.buildId },
          data: { imageDigest: digest, deploymentId: deployment.id, deployErrorCode: null },
        });
        await recordAuditEvent(tx, {
          action: "deployment.queued",
          projectId: app.projectId,
          applicationId: app.id,
          deploymentId: deployment.id,
          metadata: { image, commitSha: ctx.commitSha, buildId: ctx.buildId },
        });
        await updateFencedJob(tx, job, { status: "DONE", lockedUntil: null });
        return { status: "queued", deploymentId: deployment.id };
      }),

    markNotDeployed: (job, code) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, {
          status: code === "SUPERSEDED" ? "DONE" : "FAILED",
          lockedUntil: null,
          lastErrorCode: code,
        });
        const { count } = await tx.build.updateMany({
          where: { id: job.buildId, deploymentId: null, deployErrorCode: null },
          data: { deployErrorCode: code },
        });
        if (count === 0) return;
        const build = await tx.build.findUniqueOrThrow({
          where: { id: job.buildId },
          include: { application: { select: { projectId: true } } },
        });
        await recordAuditEvent(tx, {
          action: "build.not_deployed",
          projectId: build.application.projectId,
          applicationId: build.applicationId,
          metadata: { buildId: build.id, commitSha: build.commitSha, reason: code },
        });
      }),
  };
}
