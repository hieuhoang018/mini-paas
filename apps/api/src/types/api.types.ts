import type { AdminOverviewService } from "../services/admin-overview.service.js";
import type { AuthMode } from "@minipaas/contracts";
import type { ResolveUser } from "../plugins/current-user.plugin.js";
import type { AuthRoutesOptions } from "../routes/auth.routes.js";
import type { ApplicationService } from "../services/application.service.js";
import type { AuditService } from "../services/audit.service.js";
import type { BuildService } from "../services/build.service.js";
import type { ClusterService } from "../services/cluster.service.js";
import type { DeploymentService } from "../services/deployment.service.js";
import type { EnvVarService } from "../services/env-var.service.js";
import type { GithubWebhookService } from "../services/github-webhook.service.js";
import type { GithubService } from "../services/github.service.js";
import type { LogService } from "../services/log.service.js";
import type { MeService } from "../services/me.service.js";
import type { ProjectService } from "../services/project.service.js";
import type { RuntimeService } from "../services/runtime.service.js";
import type { UserAdminService } from "../services/user-admin.service.js";
import type { OriginPolicy } from "../utils/origin-policy.js";

export interface ApiServices {
  projects: ProjectService;
  applications: ApplicationService;
  deployments: DeploymentService;
  envVars: EnvVarService;
  adminOverview: AdminOverviewService;
  builds: BuildService;
  logs: LogService;
  runtime: RuntimeService;
  audit: AuditService;
  cluster: ClusterService;
  github: GithubService;
  webhooks: GithubWebhookService;
  users: UserAdminService;
  me: MeService;
}

/** How /api/v1 authenticates: built by `createAuth` from AUTH_MODE. */
export interface ApiAuth {
  mode: AuthMode;
  /** Same-origin rule for state-changing requests (CSRF). */
  isAllowedOrigin: OriginPolicy;
  routes: AuthRoutesOptions;
}

export interface ApiV1Options {
  services: ApiServices;
  resolveUser: ResolveUser;
  auth: ApiAuth;
}
