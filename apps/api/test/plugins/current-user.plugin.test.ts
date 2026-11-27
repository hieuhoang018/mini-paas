import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { registerCurrentUser } from "../../src/plugins/current-user.plugin.js";
import { registerErrorHandler } from "../../src/plugins/error-handler.plugin.js";
import { ALICE } from "../helpers/fixtures.js";

function build(user: typeof ALICE | null) {
  const app = Fastify();
  registerErrorHandler(app);
  app.register(async (scope) => {
    registerCurrentUser(scope, async () => user);
    // A sibling plugin, like the real route plugins, must still see the user.
    scope.register(async (routes) => {
      routes.get("/whoami", async (request) => ({ id: request.currentUser.id }));
    });
  });
  return app;
}

describe("registerCurrentUser", () => {
  it("makes the user available to nested route plugins", async () => {
    const app = build(ALICE);
    const res = await app.inject({ method: "GET", url: "/whoami" });
    expect(res.json()).toEqual({ id: ALICE.id });
    await app.close();
  });

  it("rejects with 401 when no user resolves", async () => {
    const app = build(null);
    const res = await app.inject({ method: "GET", url: "/whoami" });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("UNAUTHORIZED");
    await app.close();
  });
});
