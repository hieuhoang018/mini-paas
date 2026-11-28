import type { ResolveUser } from "../plugins/current-user.plugin.js";
import type { ApplicationService } from "../services/application.service.js";
import type { DeploymentService } from "../services/deployment.service.js";
import type { LogService } from "../services/log.service.js";
import type { ProjectService } from "../services/project.service.js";

export interface ApiServices {
  projects: ProjectService;
  applications: ApplicationService;
  deployments: DeploymentService;
  logs: LogService;
}

export interface ApiV1Options {
  services: ApiServices;
  resolveUser: ResolveUser;
}
