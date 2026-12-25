import type { FastifyPluginAsync } from "fastify";
import { toInviteDto, toUserSummaryDto } from "../mappers/user-admin.mapper.js";
import {
  createInviteBodySchema,
  inviteParamsSchema,
  updateUserBodySchema,
  userParamsSchema,
} from "../schemas/user-admin.schemas.js";
import type { UserAdminService } from "../services/user-admin.service.js";
import { parseWith } from "../utils/parse-with.js";

/** Users and invites, for admins (the service answers 403 to everyone else). */
export const userAdminRoutes: FastifyPluginAsync<{ users: UserAdminService }> = async (
  app,
  { users },
) => {
  app.get("/users", async (request) => {
    const list = await users.listUsers(request.currentUser);
    return { items: list.map(toUserSummaryDto) };
  });

  app.patch("/users/:userId", async (request) => {
    const { userId } = parseWith(userParamsSchema, request.params);
    const changes = parseWith(updateUserBodySchema, request.body);
    return toUserSummaryDto(await users.updateUser(request.currentUser, userId, changes));
  });

  app.get("/invites", async (request) => {
    const list = await users.listInvites(request.currentUser);
    return { items: list.map(toInviteDto) };
  });

  app.post("/invites", async (request, reply) => {
    const body = parseWith(createInviteBodySchema, request.body);
    const invite = await users.invite(request.currentUser, body);
    return reply.code(201).send(toInviteDto(invite));
  });

  app.delete("/invites/:inviteId", async (request, reply) => {
    const { inviteId } = parseWith(inviteParamsSchema, request.params);
    await users.revokeInvite(request.currentUser, inviteId);
    return reply.code(204).send();
  });
};
