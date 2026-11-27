import type { FastifyInstance, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../errors/unauthorized.error.js";
import type { CurrentUser } from "../types/user.types.js";

export type ResolveUser = (request: FastifyRequest) => Promise<CurrentUser | null>;

/**
 * Attaches `request.currentUser` to every request in `app`'s scope, or rejects with 401.
 * Called directly on the scope (not `register`ed) so the hook covers sibling route plugins;
 * Fastify would otherwise encapsulate it inside its own child scope.
 */
export function registerCurrentUser(app: FastifyInstance, resolveUser: ResolveUser): void {
  app.decorateRequest("currentUser", null as unknown as CurrentUser);
  app.addHook("onRequest", async (request) => {
    const user = await resolveUser(request);
    if (!user) throw new UnauthorizedError();
    request.currentUser = user;
  });
}
