import type { FastifyPluginAsync } from "fastify";
import { toProjectDto } from "../mappers/project.mapper.js";
import { deleteQuerySchema } from "../schemas/delete.schemas.js";
import {
  createProjectBodySchema,
  listProjectsQuerySchema,
  projectParamsSchema,
} from "../schemas/project.schemas.js";
import type { ProjectService } from "../services/project.service.js";
import { parseWith } from "../utils/parse-with.js";

export const projectRoutes: FastifyPluginAsync<{ projects: ProjectService }> = async (
  app,
  { projects },
) => {
  app.post("/projects", async (request, reply) => {
    const body = parseWith(createProjectBodySchema, request.body);
    const project = await projects.create(request.currentUser, body);
    return reply.code(201).send(toProjectDto(project));
  });

  app.get("/projects", async (request) => {
    const { all } = parseWith(listProjectsQuerySchema, request.query);
    const list = await projects.list(request.currentUser, { all: all === "true" });
    return { items: list.map(toProjectDto) };
  });

  app.get("/projects/:projectId", async (request) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    return toProjectDto(await projects.get(request.currentUser, projectId));
  });

  app.get("/projects/:projectId/quota", async (request) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    return projects.quota(request.currentUser, projectId);
  });

  app.delete("/projects/:projectId", async (request, reply) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    const { confirm } = parseWith(deleteQuerySchema, request.query);
    await projects.delete(request.currentUser, projectId, confirm);
    return reply.code(202).send({ status: "DELETING" });
  });
};
