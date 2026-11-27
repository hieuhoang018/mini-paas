import type { FastifyPluginAsync } from "fastify";
import { toDeploymentDto, toQueuedDeploymentDto } from "../mappers/deployment.mapper.js";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import { paginationQuerySchema } from "../schemas/common.schemas.js";
import {
  createDeploymentBodySchema,
  deploymentParamsSchema,
} from "../schemas/deployment.schemas.js";
import type { DeploymentService } from "../services/deployment.service.js";
import { parseWith } from "../utils/parse-with.js";

export const deploymentRoutes: FastifyPluginAsync<{ deployments: DeploymentService }> = async (
  app,
  { deployments },
) => {
  // 202: the deployment is recorded and queued; the worker applies it asynchronously.
  app.post("/applications/:applicationId/deployments", async (request, reply) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const overrides = parseWith(createDeploymentBodySchema, request.body ?? undefined);
    const deployment = await deployments.queue(request.currentUser, applicationId, overrides);
    return reply.code(202).send(toQueuedDeploymentDto(deployment));
  });

  app.get("/applications/:applicationId/deployments", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const page = parseWith(paginationQuerySchema, request.query);
    const result = await deployments.list(request.currentUser, applicationId, page);
    return { items: result.items.map(toDeploymentDto), nextCursor: result.nextCursor };
  });

  app.get("/deployments/:deploymentId", async (request) => {
    const { deploymentId } = parseWith(deploymentParamsSchema, request.params);
    return toDeploymentDto(await deployments.get(request.currentUser, deploymentId));
  });
};
