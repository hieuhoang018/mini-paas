import type { ResolveUser } from "../plugins/current-user.plugin.js";
import type { ApplicationService } from "../services/application.service.js";
import type { AuditService } from "../services/audit.service.js";
import type { BuildService } from "../services/build.service.js";
import type { ClusterService } from "../services/cluster.service.js";
import type { DeploymentService } from "../services/deployment.service.js";
import type { GithubWebhookService } from "../services/github-webhook.service.js";
import type { GithubService } from "../services/github.service.js";
import type { LogService } from "../services/log.service.js";
import type { ProjectService } from "../services/project.service.js";
import type { RuntimeService } from "../services/runtime.service.js";

export interface ApiServices {
  projects: ProjectService;
  applications: ApplicationService;
  deployments: DeploymentService;
  builds: BuildService;
  logs: LogService;
  runtime: RuntimeService;
  audit: AuditService;
  cluster: ClusterService;
  github: GithubService;
  webhooks: GithubWebhookService;
}

export interface ApiV1Options {
  services: ApiServices;
  resolveUser: ResolveUser;
}
