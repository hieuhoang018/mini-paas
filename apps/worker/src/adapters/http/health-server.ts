import { createServer, type Server } from "node:http";
import type { ReadinessReport } from "../../types/health.types.js";

export interface HealthServerOptions {
  host: string;
  port: number;
  readiness: () => ReadinessReport;
}

/**
 * GET /health/live (200 while the process runs) and GET /health/ready (200 or 503 with the
 * checks), like the API's. Nothing else: every other path is 404. No secrets in replies.
 */
export function createHealthServer({ readiness }: Pick<HealthServerOptions, "readiness">): Server {
  return createServer((request, response) => {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(body));
    };
    const path = (request.url ?? "").split("?")[0];
    if (request.method !== "GET" && request.method !== "HEAD") {
      return send(405, { error: { code: "METHOD_NOT_ALLOWED" } });
    }
    if (path === "/health/live") return send(200, { status: "ok" });
    if (path === "/health/ready") {
      const report = readiness();
      return send(report.status === "ok" ? 200 : 503, report);
    }
    return send(404, { error: { code: "NOT_FOUND" } });
  });
}

/** Starts the health server; resolves once it listens, rejects if the port is taken. */
export function startHealthServer(options: HealthServerOptions): Promise<Server> {
  const server = createHealthServer(options);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}
