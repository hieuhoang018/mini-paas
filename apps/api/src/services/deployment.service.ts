import type { Application, Deployment } from "@minipaas/db";
import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type {
  DeploymentRepository,
  DeploymentWithJob,
} from "../repositories/deployment.repository.js";
import type { CreateDeploymentBody } from "../schemas/deployment.schemas.js";
import type { WorkloadConfig } from "../types/application.types.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import type { CurrentUser } from "../types/user.types.js";

export interface DeploymentService {
  queue(
    user: CurrentUser,
    applicationId: string,
    overrides: CreateDeploymentBody,
  ): Promise<DeploymentWithJob>;
  list(user: CurrentUser, applicationId: string, page: PageRequest): Promise<Page<Deployment>>;
  get(user: CurrentUser, deploymentId: string): Promise<DeploymentWithJob>;
}

export interface DeploymentServiceDeps {
  applications: ApplicationRepository;
  deployments: DeploymentRepository;
}

/** The app's desired settings with any per-deploy overrides applied. */
export function resolveWorkloadConfig(
  app: Application,
  overrides: CreateDeploymentBody,
): WorkloadConfig {
  return {
    image: overrides.image ?? app.imageReference,
    containerPort: overrides.containerPort ?? app.containerPort,
    cpuMillicores: overrides.resources?.cpuMillicores ?? app.cpuMillicores,
    memoryMiB: overrides.resources?.memoryMiB ?? app.memoryMiB,
    replicas: app.replicas,
    healthCheckPath:
      overrides.healthCheckPath === undefined ? app.healthCheckPath : overrides.healthCheckPath,
  };
}

export function createDeploymentService({
  applications,
  deployments,
}: DeploymentServiceDeps): DeploymentService {
  async function requireApplication(user: CurrentUser, applicationId: string) {
    const app = await applications.findByIdForOwner(applicationId, user.id);
    if (!app) throw new NotFoundError("Application");
    return app;
  }

  return {
    async queue(user, applicationId, overrides) {
      const app = await requireApplication(user, applicationId);
      return deployments.queue({
        applicationId,
        requestedById: user.id,
        config: resolveWorkloadConfig(app, overrides),
      });
    },

    async list(user, applicationId, page) {
      await requireApplication(user, applicationId);
      return deployments.listByApplication(applicationId, page);
    },

    async get(user, deploymentId) {
      const deployment = await deployments.findByIdForOwner(deploymentId, user.id);
      if (!deployment) throw new NotFoundError("Deployment");
      return deployment;
    },
  };
}
