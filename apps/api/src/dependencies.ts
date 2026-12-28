import type { PrismaClient } from "@minipaas/db";
import type { GithubOAuthClient } from "@minipaas/github";
import { DEFAULT_PLATFORM_LIMITS } from "./constants/limits.js";
import { SESSION_COOKIE, SIGN_IN_RATE_LIMIT, SIGN_IN_RATE_WINDOW_MS } from "./constants/auth.js";
import type { ResolveUser } from "./plugins/current-user.plugin.js";
import { createAccountRepository } from "./repositories/account.repository.js";
import { createInviteRepository } from "./repositories/invite.repository.js";
import { createSessionRepository } from "./repositories/session.repository.js";
import { createUserRepository } from "./repositories/user.repository.js";
import { createAuthService } from "./services/auth.service.js";
import { createSessionService, type SessionService } from "./services/session.service.js";
import { createMeService } from "./services/me.service.js";
import { createUserAdminService } from "./services/user-admin.service.js";
import type { ApiAuth } from "./types/api.types.js";
import type { AuthConfig } from "./types/config.types.js";
import type { CurrentUser } from "./types/user.types.js";
import { parseCookies } from "./utils/cookies.js";
import { devOriginPolicy, exactOriginPolicy } from "./utils/origin-policy.js";
import { createRateLimiter } from "./utils/rate-limiter.js";
import { createApplicationRepository } from "./repositories/application.repository.js";
import { createAuditRepository } from "./repositories/audit.repository.js";
import { createBuildRepository } from "./repositories/build.repository.js";
import { createDeletionRepository } from "./repositories/deletion.repository.js";
import { createDeploymentRepository } from "./repositories/deployment.repository.js";
import { createEnvVarRepository } from "./repositories/env-var.repository.js";
import { createGithubInstallationRepository } from "./repositories/github-installation.repository.js";
import { createOverviewRepository } from "./repositories/overview.repository.js";
import { createProjectRepository } from "./repositories/project.repository.js";
import { createWebhookDeliveryRepository } from "./repositories/webhook-delivery.repository.js";
import { createAdminOverviewService } from "./services/admin-overview.service.js";
import { createApplicationService } from "./services/application.service.js";
import { createAuditService } from "./services/audit.service.js";
import { createBuildService } from "./services/build.service.js";
import { createClusterService } from "./services/cluster.service.js";
import { createDeploymentService } from "./services/deployment.service.js";
import { createEnvVarService } from "./services/env-var.service.js";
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
  config: Pick<ApiConfig, "appDomain" | "appPublicPort" | "registryUrl"> &
    Partial<Pick<ApiConfig, "envKeyring" | "limits">>,
  cluster?: ClusterReader,
  github: GithubIntegration | null = null,
  githubUsers: Pick<GithubOAuthClient, "findUserByLogin"> | null = null,
): ApiServices {
  const limits = config.limits ?? DEFAULT_PLATFORM_LIMITS;
  const projects = createProjectRepository(prisma);
  const users = createUserRepository(prisma);
  const applications = createApplicationRepository(prisma);
  const deployments = createDeploymentRepository(prisma, limits.projectQuota);
  const deletions = createDeletionRepository(prisma);
  const registryHost = new URL(config.registryUrl).host;
  const githubService = createGithubService({
    installations: createGithubInstallationRepository(prisma),
    integration: github,
    registryHost,
  });

  return {
    projects: createProjectService({ projects, deletions, limits }),
    applications: createApplicationService({
      projects,
      applications,
      deletions,
      appDomain: config.appDomain,
      appPublicPort: config.appPublicPort,
      maxAppsPerProject: limits.appsPerProject,
      github: githubService,
    }),
    deployments: createDeploymentService({ applications, deployments }),
    adminOverview: createAdminOverviewService({ overview: createOverviewRepository(prisma) }),
    envVars: createEnvVarService({
      applications,
      envVars: createEnvVarRepository(prisma),
      keyring: config.envKeyring ?? null,
    }),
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
    me: createMeService({ users, limits }),
    users: createUserAdminService({
      users,
      invites: createInviteRepository(prisma),
      githubUsers,
    }),
  };
}

export interface CreateAuthOptions {
  /** Dev auth: the local admin every request acts as. */
  devAdmin?: CurrentUser;
  /** GitHub sign-in: the App's OAuth client. */
  oauth?: GithubOAuthClient;
  onRevokeError?: (error: unknown) => void;
  now?: () => Date;
}

/**
 * Builds request authentication from AUTH_MODE (ADR 0002): who the caller is, the Origin
 * rule, and the sign-in routes. `sessions` is returned so the server can sweep expired rows.
 */
export function createAuth(
  prisma: PrismaClient,
  config: AuthConfig,
  options: CreateAuthOptions,
): { auth: ApiAuth; resolveUser: ResolveUser; sessions: SessionService | null } {
  const signInLimiter = createRateLimiter(SIGN_IN_RATE_LIMIT, SIGN_IN_RATE_WINDOW_MS);

  if (config.mode === "dev") {
    const { devAdmin } = options;
    if (!devAdmin) throw new Error("dev auth needs the local admin");
    return {
      auth: {
        mode: "dev",
        isAllowedOrigin: devOriginPolicy,
        routes: {
          github: null,
          sessions: null,
          dashboardOrigin: config.dashboardOrigin,
          secureCookies: false,
          signInLimiter,
        },
      },
      resolveUser: async () => devAdmin,
      sessions: null,
    };
  }

  if (!options.oauth) throw new Error("GitHub sign-in needs the OAuth client");
  const sessions = createSessionService({
    sessions: createSessionRepository(prisma),
    ...(options.now ? { now: options.now } : {}),
  });
  const github = createAuthService({
    oauth: options.oauth,
    accounts: createAccountRepository(prisma),
    sessions,
    redirectUri: `${config.dashboardOrigin}/api/v1/auth/github/callback`,
    bootstrapAdminLogin: config.bootstrapAdminLogin,
    ...(options.onRevokeError ? { onRevokeError: options.onRevokeError } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  return {
    auth: {
      mode: "github",
      isAllowedOrigin: exactOriginPolicy(config.dashboardOrigin),
      routes: {
        github,
        sessions,
        dashboardOrigin: config.dashboardOrigin,
        secureCookies: config.secureCookies,
        signInLimiter,
      },
    },
    resolveUser: (request) =>
      sessions.authenticate(parseCookies(request.headers.cookie).get(SESSION_COOKIE)),
    sessions,
  };
}
