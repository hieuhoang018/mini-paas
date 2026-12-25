import type { FastifyInstance } from "fastify";
import { ForbiddenError } from "../errors/forbidden.error.js";
import type { OriginPolicy } from "../utils/origin-policy.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard (ADR 0002): state-changing requests must come from an allowed `Origin`. Runs
 * before authentication, so a forged request is refused without touching the session.
 * Called directly on the scope so it covers sibling route plugins.
 */
export function registerOriginCheck(app: FastifyInstance, isAllowed: OriginPolicy): void {
  app.addHook("onRequest", async (request) => {
    if (SAFE_METHODS.has(request.method)) return;
    const origin = request.headers.origin;
    if (!isAllowed(typeof origin === "string" ? origin : undefined)) {
      throw new ForbiddenError(
        "ORIGIN_REJECTED",
        "This request must come from the MiniPaaS dashboard",
      );
    }
  });
}
