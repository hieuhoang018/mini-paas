import type { Deployment } from "@minipaas/db";
import type { DeploymentWithBuild } from "../repositories/deployment.repository.js";
import type { DeploymentDto, QueuedDeploymentDto } from "@minipaas/contracts";

export function toDeploymentDto(deployment: DeploymentWithBuild): DeploymentDto {
  return {
    id: deployment.id,
    applicationId: deployment.applicationId,
    status: deployment.status,
    image: deployment.image,
    containerPort: deployment.containerPort,
    resources: { cpuMillicores: deployment.cpuMillicores, memoryMiB: deployment.memoryMiB },
    replicas: deployment.replicas,
    healthCheckPath: deployment.healthCheckPath,
    error: deployment.errorCode
      ? { code: deployment.errorCode, message: deployment.safeErrorMessage }
      : null,
    trigger: deployment.trigger,
    commitSha: deployment.commitSha,
    build: deployment.build
      ? {
          id: deployment.build.id,
          commitMessage: deployment.build.commitMessage,
          runUrl: deployment.build.runUrl,
        }
      : null,
    requestedById: deployment.requestedById,
    createdAt: deployment.createdAt.toISOString(),
    startedAt: deployment.startedAt?.toISOString() ?? null,
    finishedAt: deployment.finishedAt?.toISOString() ?? null,
    durationMs: deployment.finishedAt
      ? deployment.finishedAt.getTime() - deployment.createdAt.getTime()
      : null,
  };
}

/** A just-queued deployment is always QUEUED (the API never returns another state here). */
export function toQueuedDeploymentDto(deployment: Deployment): QueuedDeploymentDto {
  return { deploymentId: deployment.id, status: "QUEUED" };
}
