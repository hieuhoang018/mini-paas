import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { healthRoutes } from "./routes/health.routes.js";

/**
 * Builds the API without listening on a port, so tests can use `app.inject()`.
 * Wiring only: route handlers live in routes/, logic in services/.
 */
export function buildApp(options: FastifyServerOptions = {}): FastifyInstance {
  const app = Fastify(options);
  app.register(healthRoutes);
  return app;
}
