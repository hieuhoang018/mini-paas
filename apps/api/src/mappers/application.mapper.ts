import type { ApplicationWithLatest } from "../repositories/application.repository.js";
import type { ApplicationDto } from "@minipaas/contracts";
import { toApplicationSourceDto } from "./application-source.mapper.js";
import { toDeploymentDto } from "./deployment.mapper.js";

export function toApplicationDto(app: ApplicationWithLatest, url: string): ApplicationDto {
  return {
    id: app.id,
    projectId: app.projectId,
    name: app.name,
    slug: app.slug,
    source: toApplicationSourceDto(app),
    image: app.imageReference,
    containerPort: app.containerPort,
    resources: { cpuMillicores: app.cpuMillicores, memoryMiB: app.memoryMiB },
    replicas: app.replicas,
    healthCheckPath: app.healthCheckPath,
    hostname: app.hostname,
    url,
    status: app.status,
    latestDeployment: app.latestDeployment ? toDeploymentDto(app.latestDeployment) : null,
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
  };
}
