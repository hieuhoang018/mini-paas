import type { FastifyPluginAsync } from "fastify";
import { toUserDto } from "../mappers/user.mapper.js";

export const meRoutes: FastifyPluginAsync = async (app) => {
  app.get("/me", async (request) => toUserDto(request.currentUser));
};
