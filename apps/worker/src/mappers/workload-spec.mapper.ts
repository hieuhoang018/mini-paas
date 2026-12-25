import type { AppWorkloadSpec } from "@minipaas/kubernetes";
import type { DeploymentContext } from "../types/deployment.types.js";

/**
 * Builds the Kubernetes package's input from the deployment's DB snapshot and its
 * already-decrypted variables.
 */
export function toWorkloadSpec(
  ctx: DeploymentContext,
  env: Readonly<Record<string, string>> = {},
): AppWorkloadSpec {
  return {
    projectId: ctx.projectId,
    applicationId: ctx.applicationId,
    deploymentId: ctx.deploymentId,
    namespace: ctx.namespace,
    image: ctx.image,
    containerPort: ctx.containerPort,
    hostname: ctx.hostname,
    cpuMillicores: ctx.cpuMillicores,
    memoryMiB: ctx.memoryMiB,
    replicas: ctx.replicas,
    ...(ctx.healthCheckPath ? { healthCheckPath: ctx.healthCheckPath } : {}),
    env,
  };
}
