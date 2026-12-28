import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { startHealthServer } from "../../../src/adapters/http/health-server.js";
import type { ReadinessReport } from "../../../src/types/health.types.js";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function serve(report: ReadinessReport) {
  const server = await startHealthServer({ host: "127.0.0.1", port: 0, readiness: () => report });
  close = () => new Promise((resolve) => server.close(() => resolve()));
  const { port } = server.address() as AddressInfo;
  return (path: string, method = "GET") => fetch(`http://127.0.0.1:${port}${path}`, { method });
}

const ok: ReadinessReport = {
  status: "ok",
  checks: { database: { status: "ok" }, kubernetes: { status: "ok" } },
};

describe("health server", () => {
  it("answers liveness and readiness", async () => {
    const get = await serve(ok);
    expect((await get("/health/live")).status).toBe(200);
    const ready = await get("/health/ready");
    expect(ready.status).toBe(200);
    expect(await ready.json()).toEqual(ok);
  });

  it("answers 503 when not ready, 404 elsewhere, 405 for writes", async () => {
    const get = await serve({
      status: "error",
      checks: {
        database: { status: "ok" },
        kubernetes: { status: "error", message: "no recent success" },
      },
    });
    expect((await get("/health/ready")).status).toBe(503);
    expect((await get("/metrics")).status).toBe(404);
    expect((await get("/health/live", "POST")).status).toBe(405);
  });

  it("fails to start when the port is taken", async () => {
    const first = await startHealthServer({ host: "127.0.0.1", port: 0, readiness: () => ok });
    const { port } = first.address() as AddressInfo;
    close = () => new Promise((resolve) => first.close(() => resolve()));
    await expect(
      startHealthServer({ host: "127.0.0.1", port, readiness: () => ok }),
    ).rejects.toThrow(/EADDRINUSE/);
  });
});
