import type { PrismaClient } from "@minipaas/db";
import { createApplicationRepository } from "./repositories/application.repository.js";
import { createAuditRepository } from "./repositories/audit.repository.js";
import { createBuildRepository } from "./repositories/build.repository.js";
import { createDeletionRepository } from "./repositories/deletion.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createGithubInstallationRepository } from "./repositories/github-installation.repository.js";
import { createProjectRepository } from "./repositories/project.repository.js";
import { createWebhookDeliveryRepository } from "./repositories/webhook-delivery.repository.js";
import { createApplicationService } from "./services/application.service.js";
import { createAuditService } from "./services/audit.service.js";
import { createBuildService } from "./services/build.service.js";
import { createClusterService } from "./services/cluster.service.js";
import { createDeploymentService } from "./services/deployment.service.js";
import { createGithubWebhookService } from "./services/github-webhook.service.js";
import { createGithubService } from "./services/github.service.js";
import { createLogService } from "./services/log.service.js";
import { createProjectService } from "./services/project.service.js";
import { createRuntimeService } from "./services/runtime.service.js";
import type { ApiServices } from "./types/api.types.js";
import type { ClusterReader } from "./types/cluster.types.js";
import type { ApiConfig } from "./types/config.types.js";
import type { GithubIntegration } from "./types/github.types.js";

/**
 * Composition root: builds repositories and services from one Prisma client. `cluster` and
 * `github` are optional: without them, logs and runtime status, or the GitHub endpoints and
 * GitHub apps, answer 503 and everything else works.
 */
export function createServices(
  prisma: PrismaClient,
  config: Pick<ApiConfig, "appDomain" | "appPublicPort" | "registryUrl">,
  cluster?: ClusterReader,
  github: GithubIntegration | null = null,
): ApiServices {
  const projects = createProjectRepository(prisma);
  const applications = createApplicationRepository(prisma);
  const deployments = createDeploymentRepository(prisma);
  const deletions = createDeletionRepository(prisma);
  const registryHost = new URL(config.registryUrl).host;
  const githubService = createGithubService({
    installations: createGithubInstallationRepository(prisma),
    integration: github,
    registryHost,
  });

  return {
    projects: createProjectService({ projects, deletions }),
    applications: createApplicationService({
      projects,
      applications,
      deletions,
      appDomain: config.appDomain,
      appPublicPort: config.appPublicPort,
      github: githubService,
    }),
    deployments: createDeploymentService({ applications, deployments }),
    builds: createBuildService({ applications, builds: createBuildRepository(prisma) }),
    logs: createLogService({ projects, applications, cluster }),
    runtime: createRuntimeService({ projects, applications, cluster }),
    audit: createAuditService({ audit: createAuditRepository(prisma), projects, applications }),
    cluster: createClusterService({ cluster }),
    github: githubService,
    webhooks: createGithubWebhookService({
      deliveries: createWebhookDeliveryRepository(prisma),
      integration: github,
      registryHost,
    }),
  };
}
