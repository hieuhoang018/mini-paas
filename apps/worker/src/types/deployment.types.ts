import type { DeploymentStatus, EnvVarSnapshot } from "@minipaas/db";

/** Everything the worker needs from the DB to render and apply one deployment. */
export interface DeploymentContext {
  deploymentId: string;
  status: DeploymentStatus;
  projectId: string;
  namespace: string;
  applicationId: string;
  hostname: string;
  image: string;
  containerPort: number;
  cpuMillicores: number;
  memoryMiB: number;
  replicas: number;
  healthCheckPath: string | null;
  /** Variables as queued; secrets still encrypted. */
  envVars: EnvVarSnapshot[];
}

export type ActiveDeploymentStatus = Extract<DeploymentStatus, "QUEUED" | "APPLYING">;
