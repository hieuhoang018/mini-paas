import type { FastifyPluginAsync } from "fastify";
import { toAuditEventDto } from "../mappers/audit.mapper.js";
import { applicationParamsSchema } from "../schemas/application.schemas.js";
import { paginationQuerySchema } from "../schemas/common.schemas.js";
import { projectParamsSchema } from "../schemas/project.schemas.js";
import type { AuditService } from "../services/audit.service.js";
import { parseWith } from "../utils/parse-with.js";

export const auditRoutes: FastifyPluginAsync<{ audit: AuditService }> = async (app, { audit }) => {
  app.get("/projects/:projectId/events", async (request) => {
    const { projectId } = parseWith(projectParamsSchema, request.params);
    const page = parseWith(paginationQuerySchema, request.query);
    const result = await audit.listProjectEvents(request.currentUser, projectId, page);
    return { items: result.items.map(toAuditEventDto), nextCursor: result.nextCursor };
  });

  app.get("/applications/:applicationId/events", async (request) => {
    const { applicationId } = parseWith(applicationParamsSchema, request.params);
    const page = parseWith(paginationQuerySchema, request.query);
    const result = await audit.listApplicationEvents(request.currentUser, applicationId, page);
    return { items: result.items.map(toAuditEventDto), nextCursor: result.nextCursor };
  });
};
