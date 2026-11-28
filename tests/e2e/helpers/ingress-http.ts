import { request } from "node:http";
import { E2E } from "./e2e-env.js";

export interface IngressResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

/**
 * GET through Traefik with an explicit Host header, like a browser visiting
 * http://<hostname>:8080. Avoids relying on *.localhost DNS resolution.
 */
export function getViaIngress(hostname: string, path = "/"): Promise<IngressResponse> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: E2E.ingressHost,
        port: E2E.ingressPort,
        path,
        method: "GET",
        headers: { Host: hostname },
        timeout: 5_000,
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`GET ${hostname}${path} timed out`)));
    req.on("error", reject);
    req.end();
  });
}
