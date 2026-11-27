import type { PrismaClient } from "@minipaas/db";
import { createApplicationRepository } from "./repositories/application.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createProjectRepository } from "./repositories/project.repository.js";
import { createApplicationService } from "./services/application.service.js";
import { createDeploymentService } from "./services/deployment.service.js";
import { createProjectService } from "./services/project.service.js";
import type { ApiServices } from "./types/api.types.js";
import type { ApiConfig } from "./types/config.types.js";

/** Composition root: builds repositories and services from one Prisma client. */
export function createServices(
  prisma: PrismaClient,
  config: Pick<ApiConfig, "appDomain" | "appPublicPort">,
): ApiServices {
  const projects = createProjectRepository(prisma);
  const applications = createApplicationRepository(prisma);
  const deployments = createDeploymentRepository(prisma);

  return {
    projects: createProjectService({ projects }),
    applications: createApplicationService({ projects, applications, ...config }),
    deployments: createDeploymentService({ applications, deployments }),
  };
}
