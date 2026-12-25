import type { FastifyPluginAsync } from "fastify";
import { toEnvVarDto } from "../mappers/env-var.mapper.js";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import { replaceEnvVarsBodySchema } from "../schemas/env-var.schemas.js";
import type { EnvVarService } from "../services/env-var.service.js";
import { parseWith } from "../utils/parse-with.js";

export const envVarRoutes: FastifyPluginAsync<{ envVars: EnvVarService }> = async (
  app,
  { envVars },
) => {
  app.get("/applications/:applicationId/env", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const rows = await envVars.list(request.currentUser, applicationId);
    return { variables: rows.map(toEnvVarDto) };
  });

  // Saves only; the next deployment picks the variables up.
  app.put("/applications/:applicationId/env", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const body = parseWith(replaceEnvVarsBodySchema, request.body);
    const rows = await envVars.replace(request.currentUser, applicationId, body);
    return { variables: rows.map(toEnvVarDto) };
  });
};
