import type { FastifyPluginAsync } from "fastify";
import { toApplicationDto } from "../mappers/application.mapper.js";
import {
  applicationParamsSchema,
  createApplicationBodySchema,
} from "../schemas/application.schemas.js";
import { deleteQuerySchema } from "../schemas/delete.schemas.js";
import { projectParamsSchema } from "../schemas/project.schemas.js";
import type { ApplicationService } from "../services/application.service.js";
import { parseWith } from "../utils/parse-with.js";

export const applicationRoutes: FastifyPluginAsync<{ applications: ApplicationService }> = async (
  app,
  { applications },
) => {
  const dto = (a: Parameters<typeof toApplicationDto>[0]) =>
    toApplicationDto(a, applications.publicUrl(a));

  app.post("/projects/:projectId/applications", async (request, reply) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    const body = parseWith(createApplicationBodySchema, request.body);
    const created = await applications.create(request.currentUser, projectId, body);
    return reply.code(201).send(dto({ ...created, latestDeployment: null }));
  });

  app.get("/projects/:projectId/applications", async (request) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    const list = await applications.list(request.currentUser, projectId);
    return { items: list.map(dto) };
  });

  app.get("/applications/:applicationId", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    return dto(await applications.get(request.currentUser, applicationId));
  });

  app.delete("/applications/:applicationId", async (request, reply) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const { confirm } = parseWith(deleteQuerySchema, request.query);
    await applications.delete(request.currentUser, applicationId, confirm);
    return reply.code(202).send({ status: "DELETING" });
  });
};
