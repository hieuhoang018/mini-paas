import type { FastifyPluginAsync } from "fastify";
import { getLiveness, getReadiness } from "../services/health.service.js";
import type { HealthCheck } from "../types/health.types.js";

export interface HealthRoutesOptions {
  checks: Record<string, HealthCheck>;
}

export const healthRoutes: FastifyPluginAsync<HealthRoutesOptions> = async (app, { checks }) => {
  app.get("/health/live", async () => getLiveness());

  app.get("/health/ready", async (_request, reply) => {
    const report = await getReadiness(checks);
    return reply.code(report.status === "ok" ? 200 : 503).send(report);
  });
};
