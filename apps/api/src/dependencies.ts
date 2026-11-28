import type { PrismaClient } from "@minipaas/db";
import { createApplicationRepository } from "./repositories/application.repository.js";
import { createAuditRepository } from "./repositories/audit.repository.js";
import { createDeletionRepository } from "./repositories/deletion.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createProjectRepository } from "./repositories/project.repository.js";
import { createApplicationService } from "./services/application.service.js";
import { createAuditService } from "./services/audit.service.js";
import { createClusterService } from "./services/cluster.service.js";
import { createDeploymentService } from "./services/deployment.service.js";
import { createLogService } from "./services/log.service.js";
import { createProjectService } from "./services/project.service.js";
import { createRuntimeService } from "./services/runtime.service.js";
import type { ApiServices } from "./types/api.types.js";
import type { ClusterReader } from "./types/cluster.types.js";
import type { ApiConfig } from "./types/config.types.js";

/**
 * Composition root: builds repositories and services from one Prisma client. `cluster` is
 * optional: without it, everything works except logs and runtime status (503).
 */
export function createServices(
  prisma: PrismaClient,
  config: Pick<ApiConfig, "appDomain" | "appPublicPort">,
  cluster?: ClusterReader,
): ApiServices {
  const projects = createProjectRepository(prisma);
  const applications = createApplicationRepository(prisma);
  const deployments = createDeploymentRepository(prisma);
  const deletions = createDeletionRepository(prisma);

  return {
    projects: createProjectService({ projects, deletions }),
    applications: createApplicationService({ projects, applications, deletions, ...config }),
    deployments: createDeploymentService({ applications, deployments }),
    logs: createLogService({ projects, applications, cluster }),
    runtime: createRuntimeService({ projects, applications, cluster }),
    audit: createAuditService({ audit: createAuditRepository(prisma), projects, applications }),
    cluster: createClusterService({ cluster }),
  };
}
