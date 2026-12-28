import type { AuthMode } from "@minipaas/contracts";
import type { FastifyPluginAsync } from "fastify";
import { toMeDto } from "../mappers/user.mapper.js";
import type { MeService } from "../services/me.service.js";

export const meRoutes: FastifyPluginAsync<{ me: MeService; authMode: AuthMode }> = async (
  app,
  { me, authMode },
) => {
  app.get("/me", async (request) => toMeDto(await me.me(request.currentUser), authMode, me.limits));
};
