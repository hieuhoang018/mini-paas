import type { FastifyPluginAsync } from "fastify";
import { registerCurrentUser } from "../plugins/current-user.plugin.js";
import type { ApiV1Options } from "../types/api.types.js";
import { applicationRoutes } from "./application.routes.js";
import { auditRoutes } from "./audit.routes.js";
import { buildRoutes } from "./build.routes.js";
import { clusterRoutes } from "./cluster.routes.js";
import { deploymentRoutes } from "./deployment.routes.js";
import { githubRoutes } from "./github.routes.js";
import { logRoutes } from "./log.routes.js";
import { meRoutes } from "./me.routes.js";
import { projectRoutes } from "./project.routes.js";
import { runtimeRoutes } from "./runtime.routes.js";

/** Everything under /api/v1: authenticated, owner-scoped resources. */
export const apiV1Routes: FastifyPluginAsync<ApiV1Options> = async (
  app,
  { services, resolveUser },
) => {
  registerCurrentUser(app, resolveUser);
  await app.register(meRoutes);
  await app.register(projectRoutes, { projects: services.projects });
  await app.register(applicationRoutes, { applications: services.applications });
  await app.register(deploymentRoutes, { deployments: services.deployments });
  await app.register(buildRoutes, { builds: services.builds });
  await app.register(logRoutes, { logs: services.logs });
  await app.register(runtimeRoutes, { runtime: services.runtime });
  await app.register(auditRoutes, { audit: services.audit });
  await app.register(clusterRoutes, { cluster: services.cluster });
  await app.register(githubRoutes, { github: services.github });
};
