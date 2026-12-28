import type { FastifyPluginAsync } from "fastify";
import { registerCurrentUser } from "../plugins/current-user.plugin.js";
import { registerOriginCheck } from "../plugins/origin-check.plugin.js";
import type { ApiV1Options } from "../types/api.types.js";
import { applicationRoutes } from "./application.routes.js";
import { auditRoutes } from "./audit.routes.js";
import { authRoutes } from "./auth.routes.js";
import { buildRoutes } from "./build.routes.js";
import { clusterRoutes } from "./cluster.routes.js";
import { deploymentRoutes } from "./deployment.routes.js";
import { envVarRoutes } from "./env-var.routes.js";
import { githubRoutes } from "./github.routes.js";
import { logRoutes } from "./log.routes.js";
import { adminRoutes } from "./admin.routes.js";
import { meRoutes } from "./me.routes.js";
import { projectRoutes } from "./project.routes.js";
import { runtimeRoutes } from "./runtime.routes.js";
import { userAdminRoutes } from "./user-admin.routes.js";

/**
 * Everything under /api/v1 except webhooks. The Origin check covers all of it; sign-in and
 * sign-out sit outside the authenticated scope, everything else requires a user.
 */
export const apiV1Routes: FastifyPluginAsync<ApiV1Options> = async (
  app,
  { services, resolveUser, auth },
) => {
  registerOriginCheck(app, auth.isAllowedOrigin);
  await app.register(authRoutes, auth.routes);

  await app.register(async (authenticated) => {
    registerCurrentUser(authenticated, resolveUser);
    await authenticated.register(meRoutes, { me: services.me, authMode: auth.mode });
    await authenticated.register(adminRoutes, { overview: services.adminOverview });
    await authenticated.register(projectRoutes, { projects: services.projects });
    await authenticated.register(applicationRoutes, { applications: services.applications });
    await authenticated.register(deploymentRoutes, { deployments: services.deployments });
    await authenticated.register(envVarRoutes, { envVars: services.envVars });
    await authenticated.register(buildRoutes, { builds: services.builds });
    await authenticated.register(logRoutes, { logs: services.logs });
    await authenticated.register(runtimeRoutes, { runtime: services.runtime });
    await authenticated.register(auditRoutes, { audit: services.audit });
    await authenticated.register(clusterRoutes, { cluster: services.cluster });
    await authenticated.register(githubRoutes, { github: services.github });
    await authenticated.register(userAdminRoutes, { users: services.users });
  });
};
