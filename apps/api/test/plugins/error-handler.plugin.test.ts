import Fastify from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { ConflictError } from "../../src/errors/conflict.error.js";
import { ValidationError } from "../../src/errors/validation.error.js";
import { registerErrorHandler } from "../../src/plugins/error-handler.plugin.js";

function build() {
  const app = Fastify();
  registerErrorHandler(app);
  app.get("/conflict", async () => {
    throw new ConflictError("SLUG_TAKEN", "taken");
  });
  app.get("/invalid", async () => {
    throw new ValidationError([{ path: "name", message: "required" }]);
  });
  app.get("/boom", async () => {
    throw new Error("db password is hunter2");
  });
  app.post("/echo", async (request) => request.body);
  return app;
}

describe("error handler", () => {
  let app: ReturnType<typeof build> | undefined;
  afterEach(async () => {
    await app?.close();
  });

  it("returns expected errors with their code and status", async () => {
    app = build();
    const res = await app.inject({ method: "GET", url: "/conflict" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: { code: "SLUG_TAKEN", message: "taken" } });
  });

  it("includes validation details", async () => {
    app = build();
    const res = await app.inject({ method: "GET", url: "/invalid" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details).toEqual({ issues: [{ path: "name", message: "required" }] });
  });

  it("hides unexpected errors behind a generic 500", async () => {
    app = build();
    const res = await app.inject({ method: "GET", url: "/boom" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong" },
    });
    expect(res.body).not.toContain("hunter2");
  });

  it("maps malformed JSON to a 400 BAD_REQUEST", async () => {
    app = build();
    const res = await app.inject({
      method: "POST",
      url: "/echo",
      headers: { "content-type": "application/json" },
      payload: "{nope",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("BAD_REQUEST");
  });

  it("returns JSON 404s for unknown routes", async () => {
    app = build();
    const res = await app.inject({ method: "GET", url: "/missing" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe("NOT_FOUND");
  });
});
