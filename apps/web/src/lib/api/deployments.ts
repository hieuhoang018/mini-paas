import type { DeploymentDto, PageDto, QueuedDeploymentDto } from "@minipaas/contracts";
import type { ResourcesInput } from "./applications";
import { apiRequest } from "./http";

/** Each field overrides the app's setting for this deploy and becomes the new setting. */
export interface DeployInput {
  image?: string;
  containerPort?: number;
  resources?: ResourcesInput;
  healthCheckPath?: string | null;
}

export const deploy = (applicationId: string, input: DeployInput = {}) =>
  apiRequest<QueuedDeploymentDto>(`/applications/${applicationId}/deployments`, {
    method: "POST",
    body: input,
  });

export const getDeployment = (deploymentId: string) =>
  apiRequest<DeploymentDto>(`/deployments/${deploymentId}`);

/** The settings a deployment ran with, to deploy them again (retry or roll back). */
export const settingsOf = (d: DeploymentDto): DeployInput => ({
  image: d.image,
  containerPort: d.containerPort,
  resources: { ...d.resources },
  healthCheckPath: d.healthCheckPath,
});

export const listDeployments = (applicationId: string, cursor?: string, limit = 20) =>
  apiRequest<PageDto<DeploymentDto>>(`/applications/${applicationId}/deployments`, {
    query: { cursor, limit },
  });
