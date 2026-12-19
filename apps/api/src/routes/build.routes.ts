import type { FastifyPluginAsync } from "fastify";
import { toBuildDto } from "../mappers/build.mapper.js";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import { paginationQuerySchema } from "../schemas/common.schemas.js";
import type { BuildService } from "../services/build.service.js";
import { parseWith } from "../utils/parse-with.js";

export const buildRoutes: FastifyPluginAsync<{ builds: BuildService }> = async (
  app,
  { builds },
) => {
  app.get("/applications/:applicationId/builds", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const page = parseWith(paginationQuerySchema, request.query);
    const result = await builds.list(request.currentUser, applicationId, page);
    return { items: result.items.map(toBuildDto), nextCursor: result.nextCursor };
  });
};
