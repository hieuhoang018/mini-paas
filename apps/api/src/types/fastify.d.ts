import type { CurrentUser } from "./user.types.js";

declare module "fastify" {
  interface FastifyRequest {
    /** Set by the current-user plugin for every /api/v1 request. */
    currentUser: CurrentUser;
  }
}
