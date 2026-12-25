import { createPrismaClient } from "@minipaas/db";
import { createGithubOAuthClient } from "@minipaas/github";
import { loadKubeConfig } from "@minipaas/kubernetes/client";
import { createClusterReader } from "./adapters/kubernetes/cluster-reader.adapter.js";
import { databaseHealthCheck } from "./adapters/database-health.adapter.js";
import { createGithubIntegration } from "./adapters/github/github-integration.adapter.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { SESSION_SWEEP_INTERVAL_MS } from "./constants/auth.js";
import { createAuth, createServices } from "./dependencies.js";
import { createUserRepository } from "./repositories/user.repository.js";
import { ensureDevAdmin } from "./services/dev-user.service.js";
import { registerGracefulShutdown } from "./utils/graceful-shutdown.js";

const config = loadConfig();
const prisma = createPrismaClient({ connectionString: config.databaseUrl });

// Dev auth: every request acts as this admin (loopback only, see config/auth-env.ts).
const devAdmin =
  config.auth.mode === "dev"
    ? await ensureDevAdmin(createUserRepository(prisma), config.auth.devAdminEmail)
    : undefined;
// GitHub sign-in (AUTH_MODE=github): the App's user authorization, also used to look up invitees.
const oauth =
  config.auth.mode === "github"
    ? createGithubOAuthClient({
        clientId: config.auth.clientId,
        clientSecret: config.auth.clientSecret,
        webUrl: config.auth.webUrl,
        apiUrl: config.auth.apiUrl,
      })
    : undefined;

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

const { auth, resolveUser, sessions } = createAuth(prisma, config.auth, {
  ...(devAdmin ? { devAdmin } : {}),
  ...(oauth ? { oauth } : {}),
  onRevokeError: (err) => app.log.warn({ err }, "could not revoke a GitHub user token"),
});

const app = buildApp({
  // The dashboard's /api proxy runs on this machine and forwards the browser's address
  // (X-Forwarded-For), which the sign-in rate limit keys on.
  fastify: { logger: { level: config.logLevel }, trustProxy: ["127.0.0.1", "::1"] },
  healthChecks: { database: databaseHealthCheck(prisma) },
  api: {
    services: createServices(prisma, config, cluster, github, oauth ?? null),
    resolveUser,
    auth,
  },
});
app.addHook("onClose", () => prisma.$disconnect());
registerGracefulShutdown(app);
if (clusterError) app.log.warn({ err: clusterError }, "no cluster access: logs are unavailable");
if (!github) app.log.info("GitHub App not configured: GitHub endpoints answer 503");

// Lookups already refuse expired sessions; this keeps the table from growing.
if (sessions) {
  const sweep = setInterval(() => {
    sessions
      .sweep()
      .catch((err: unknown) => app.log.warn({ err }, "could not delete expired sessions"));
  }, SESSION_SWEEP_INTERVAL_MS);
  sweep.unref();
  app.addHook("onClose", async () => clearInterval(sweep));
}

try {
  await app.listen({ host: config.host, port: config.port });
  if (devAdmin) {
    app.log.warn({ user: devAdmin.email }, "dev auth: all requests act as the local admin");
  } else {
    app.log.info({ dashboard: config.auth.dashboardOrigin }, "GitHub sign-in enabled");
  }
} catch (err) {
  app.log.error(err, "failed to start");
  process.exit(1);
}
