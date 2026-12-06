import { createPrismaClient } from "@minipaas/db";
import { loadKubeConfig } from "@minipaas/kubernetes/client";
import { createClusterReader } from "./adapters/kubernetes/cluster-reader.adapter.js";
import { databaseHealthCheck } from "./adapters/database-health.adapter.js";
import { createGithubIntegration } from "./adapters/github/github-integration.adapter.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createServices } from "./dependencies.js";
import { createUserRepository } from "./repositories/user.repository.js";
import { ensureDevAdmin } from "./services/dev-user.service.js";
import { registerGracefulShutdown } from "./utils/graceful-shutdown.js";

const config = loadConfig();
const prisma = createPrismaClient({ connectionString: config.databaseUrl });

// Local dev auth: every request acts as this admin (see config/env.ts for the guard rails).
const devAdmin = await ensureDevAdmin(createUserRepository(prisma), config.devAdminEmail);

// Read-only cluster access for logs. The API still starts without it (logs return 503).
let clusterError: unknown;
const cluster = (() => {
  try {
    return createClusterReader(loadKubeConfig(config.kubeContext));
  } catch (err) {
    clusterError = err;
    return undefined;
  }
})();

// GitHub App (optional). A configured but unreadable key stops startup with a clear error.
const github = config.github ? createGithubIntegration(config.github) : null;

const app = buildApp({
  fastify: { logger: { level: config.logLevel } },
  healthChecks: { database: databaseHealthCheck(prisma) },
  api: {
    services: createServices(prisma, config, cluster, github),
    resolveUser: async () => devAdmin,
  },
});
app.addHook("onClose", () => prisma.$disconnect());
registerGracefulShutdown(app);
if (clusterError) app.log.warn({ err: clusterError }, "no cluster access: logs are unavailable");
if (!github) app.log.info("GitHub App not configured: GitHub endpoints answer 503");

try {
  await app.listen({ host: config.host, port: config.port });
  app.log.warn({ user: devAdmin.email }, "dev auth: all requests act as the local admin");
} catch (err) {
  app.log.error(err, "failed to start");
  process.exit(1);
}
