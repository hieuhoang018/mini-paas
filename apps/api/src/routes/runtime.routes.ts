import type { FastifyPluginAsync } from "fastify";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import type { RuntimeService } from "../services/runtime.service.js";
import { parseWith } from "../utils/parse-with.js";

export const runtimeRoutes: FastifyPluginAsync<{ runtime: RuntimeService }> = async (
  app,
  { runtime },
) => {
  app.get("/applications/:applicationId/runtime", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    return runtime.getAppRuntime(request.currentUser, applicationId);
  });
};
