import Fastify, { type FastifyInstance } from "fastify";
import { registerErrorHandler } from "./plugins/error-handler.plugin.js";
import { apiV1Routes } from "./routes/api-v1.routes.js";
import { githubWebhookRoutes } from "./routes/github-webhook.routes.js";
import { healthRoutes } from "./routes/health.routes.js";
import type { BuildAppOptions } from "./types/app.types.js";

/**
 * Builds the API without listening on a port, so tests can use `app.inject()`.
 * Wiring only: handlers live in routes/, logic in services/, data access in repositories/.
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify(options.fastify);
  registerErrorHandler(app);
  app.register(healthRoutes, { checks: options.healthChecks ?? {} });
  if (options.api) {
    app.register(apiV1Routes, { ...options.api, prefix: "/api/v1" });
    // Its own scope: no user hook (signature auth) and a raw-body JSON parser.
    app.register(githubWebhookRoutes, {
      webhooks: options.api.services.webhooks,
      prefix: "/api/v1",
    });
  }
  return app;
}
