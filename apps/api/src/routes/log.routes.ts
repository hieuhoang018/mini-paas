import type { FastifyPluginAsync } from "fastify";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import { logQuerySchema } from "../schemas/log.schemas.js";
import type { LogService } from "../services/log.service.js";
import { parseWith } from "../utils/parse-with.js";

export const logRoutes: FastifyPluginAsync<{ logs: LogService }> = async (app, { logs }) => {
  app.get("/applications/:applicationId/logs", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const query = parseWith(logQuerySchema, request.query);
    return logs.getAppLogs(request.currentUser, applicationId, query);
  });
};
