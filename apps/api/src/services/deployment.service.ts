import type { Application } from "@minipaas/db";
import { BadRequestError } from "../errors/bad-request.error.js";
import { NotFoundError } from "../errors/not-found.error.js";
import type { ApplicationRepository } from "../repositories/application.repository.js";
import type {
  DeploymentRepository,
  DeploymentWithBuild,
  DeploymentWithJob,
} from "../repositories/deployment.repository.js";
import type { CreateDeploymentBody } from "../schemas/deployment.schemas.js";
import type { WorkloadConfig } from "../types/application.types.js";
import type { Page, PageRequest } from "../types/pagination.types.js";
import type { CurrentUser } from "../types/user.types.js";
import { assertOwner } from "../utils/access.js";
import { isPinnedTo } from "../utils/pinned-image.js";

export interface DeploymentService {
  queue(
    user: CurrentUser,
    applicationId: string,
    overrides: CreateDeploymentBody,
  ): Promise<DeploymentWithJob>;
  list(
    user: CurrentUser,
    applicationId: string,
    page: PageRequest,
  ): Promise<Page<DeploymentWithBuild>>;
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
    const app = await applications.findVisible(applicationId, user);
    if (!app) throw new NotFoundError("Application");
    return app;
  }

  return {
    /** Owner only: admins can view and delete others' apps but not deploy them. */
    async queue(user, applicationId, overrides) {
      const app = await requireApplication(user, applicationId);
      assertOwner(user, app.ownerId);
      let commitSha: string | null = null;
      // A GitHub app deploys what its builds produced: only an earlier build's pinned image
      // (retry, rollback) may be deployed by hand, never the tagless repository.
      if (app.sourceType === "GITHUB") {
        if (!overrides.image || !isPinnedTo(app.imageReference, overrides.image)) {
          throw new BadRequestError(
            "GITHUB_APP_IMAGE",
            "This app deploys its GitHub builds: push a commit, or redeploy an earlier deployment",
          );
        }
        commitSha = await deployments.findCommitForImage(app.id, overrides.image);
      }
      return deployments.queue({
        applicationId,
        requestedById: user.id,
        config: resolveWorkloadConfig(app, overrides),
        commitSha,
      });
    },

    async list(user, applicationId, page) {
      await requireApplication(user, applicationId);
      return deployments.listByApplication(applicationId, page);
    },

    async get(user, deploymentId) {
      const deployment = await deployments.findVisible(deploymentId, user);
      if (!deployment) throw new NotFoundError("Deployment");
      return deployment;
    },
  };
}
