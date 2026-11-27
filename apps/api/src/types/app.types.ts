import type { FastifyServerOptions } from "fastify";
import type { ApiV1Options } from "./api.types.js";
import type { HealthCheck } from "./health.types.js";

export interface BuildAppOptions {
  fastify?: FastifyServerOptions;
  /** Dependencies reported by /health/ready, e.g. `{ database: ... }`. */
  healthChecks?: Record<string, HealthCheck>;
  /** Mounts /api/v1 when given. Health-only setups (and tests) can leave it out. */
  api?: ApiV1Options;
}
