import { parseEnvSnapshot, recordAuditEvent, type PrismaClient } from "@minipaas/db";
import type { DeploymentContext } from "../types/deployment.types.js";
import type { DeploymentFailure } from "../types/failure.types.js";
import type { DeployJob } from "../types/job.types.js";
import { updateFencedJob } from "./job-fence.js";

/**
 * Deployment status writes. Each one runs in a transaction with a fenced job update,
 * so only the worker holding the job's lease can change the deployment.
 */
export interface DeploymentRepository {
  loadContext(deploymentId: string): Promise<DeploymentContext | null>;
  /** QUEUED -> APPLYING; sets startedAt on the first attempt only. */
  markApplying(job: DeployJob): Promise<void>;
  /** Deployment READY, app RUNNING, job DONE. */
  markReady(job: DeployJob): Promise<void>;
  /**
   * Deployment FAILED with a safe reason, job FAILED. The app becomes FAILED only if it never
   * had a successful deployment: otherwise the previous revision keeps serving (rolling update
   * with maxUnavailable 0), so it stays RUNNING.
   */
  markFailed(
    job: DeployJob,
    failure: Pick<DeploymentFailure, "code" | "safeMessage">,
  ): Promise<void>;
}

export function createDeploymentRepository(prisma: PrismaClient): DeploymentRepository {
  return {
    async loadContext(deploymentId) {
      const row = await prisma.deployment.findUnique({
        where: { id: deploymentId },
        include: { application: { include: { project: true } } },
      });
      if (!row) return null;
      const { application: app } = row;
      return {
        deploymentId: row.id,
        status: row.status,
        projectId: app.projectId,
        namespace: app.project.namespaceName,
        applicationId: app.id,
        hostname: app.hostname,
        image: row.image,
        containerPort: row.containerPort,
        cpuMillicores: row.cpuMillicores,
        memoryMiB: row.memoryMiB,
        replicas: row.replicas,
        healthCheckPath: row.healthCheckPath,
        envVars: parseEnvSnapshot(row.envVars),
      };
    },

    markApplying: (job) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, { updatedAt: new Date() });
        await tx.deployment.update({
          where: { id: job.deploymentId },
          data: { status: "APPLYING" },
        });
        await tx.deployment.updateMany({
          where: { id: job.deploymentId, startedAt: null },
          data: { startedAt: new Date() },
        });
      }),

    markReady: (job) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, { status: "DONE", lockedUntil: null });
        const deployment = await tx.deployment.update({
          where: { id: job.deploymentId },
          data: {
            status: "READY",
            errorCode: null,
            safeErrorMessage: null,
            finishedAt: new Date(),
          },
        });
        const app = await tx.application.update({
          where: { id: deployment.applicationId },
          data: { status: "RUNNING" },
        });
        await recordAuditEvent(tx, {
          action: "deployment.ready",
          projectId: app.projectId,
          applicationId: app.id,
          deploymentId: deployment.id,
          metadata: { image: deployment.image },
        });
      }),

    markFailed: (job, failure) =>
      prisma.$transaction(async (tx) => {
        await updateFencedJob(tx, job, {
          status: "FAILED",
          lockedUntil: null,
          lastErrorCode: failure.code,
        });
        const deployment = await tx.deployment.update({
          where: { id: job.deploymentId },
          data: {
            status: "FAILED",
            errorCode: failure.code,
            safeErrorMessage: failure.safeMessage,
            finishedAt: new Date(),
          },
        });
        const previousReady = await tx.deployment.count({
          where: { applicationId: deployment.applicationId, status: "READY" },
        });
        const app = await tx.application.update({
          where: { id: deployment.applicationId },
          data: { status: previousReady > 0 ? "RUNNING" : "FAILED" },
        });
        await recordAuditEvent(tx, {
          action: "deployment.failed",
          projectId: app.projectId,
          applicationId: app.id,
          deploymentId: deployment.id,
          metadata: { image: deployment.image, errorCode: failure.code },
        });
      }),
  };
}
