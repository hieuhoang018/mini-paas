import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import type { HealthCheck } from "../../src/types/health.types.js";

const ok: HealthCheck = async () => ({ status: "ok", latencyMs: 1 });
const down: HealthCheck = async () => ({ status: "error", message: "database unreachable" });

describe("health routes", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => {
    await app?.close();
  });

  it("GET /health/live returns ok even when dependencies are down", async () => {
    app = buildApp({ healthChecks: { database: down } });
    const res = await app.inject({ method: "GET", url: "/health/live" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("GET /health/ready returns 200 when every check passes", async () => {
    app = buildApp({ healthChecks: { database: ok } });
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: "ok",
      checks: { database: { status: "ok", latencyMs: 1 } },
    });
  });

  it("GET /health/ready returns 503 with details when a check fails", async () => {
    app = buildApp({ healthChecks: { database: down } });
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      status: "error",
      checks: { database: { status: "error", message: "database unreachable" } },
    });
  });

  it("returns 404 for unknown routes", async () => {
    app = buildApp();
    const res = await app.inject({ method: "GET", url: "/nope" });
    expect(res.statusCode).toBe(404);
  });
});
