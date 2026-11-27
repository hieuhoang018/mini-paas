import Fastify, { type FastifyInstance } from "fastify";
import { healthRoutes } from "./routes/health.routes.js";
import type { BuildAppOptions } from "./types/app.types.js";

/**
 * Builds the API without listening on a port, so tests can use `app.inject()`.
 * Wiring only: route handlers live in routes/, logic in services/.
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify(options.fastify);
  app.register(healthRoutes, { checks: options.healthChecks ?? {} });
  return app;
}
