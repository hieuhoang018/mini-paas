import type { FastifyPluginAsync } from "fastify";
import { getLiveness, getReadiness } from "../services/health.service.js";

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/health/live", async () => getLiveness());

  app.get("/health/ready", async (_request, reply) => {
    const report = await getReadiness();
    return reply.code(report.status === "ok" ? 200 : 503).send(report);
  });
};
