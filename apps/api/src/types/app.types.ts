import type { FastifyServerOptions } from "fastify";
import type { HealthCheck } from "./health.types.js";

export interface BuildAppOptions {
  fastify?: FastifyServerOptions;
  /** Dependencies reported by /health/ready, e.g. `{ database: ... }`. */
  healthChecks?: Record<string, HealthCheck>;
}
