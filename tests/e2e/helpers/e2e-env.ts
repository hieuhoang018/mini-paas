import { fileURLToPath } from "node:url";

/** Settings for the end-to-end run. Overridable so CI or a busy machine can pick other ports. */
export const E2E = {
  repoRoot: fileURLToPath(new URL("../../../", import.meta.url)),
  /** Not 3001, so a dev API can keep running alongside. */
  apiPort: Number(process.env.E2E_API_PORT ?? 3101),
  /** Worker health endpoints; not 3002, so a dev worker can keep running alongside. */
  workerHealthPort: Number(process.env.E2E_WORKER_HEALTH_PORT ?? 3103),
  /** Not 3000, so a dev dashboard can keep running alongside. */
  webPort: Number(process.env.E2E_WEB_PORT ?? 3102),
  kubeContext: process.env.KUBE_CONTEXT || "k3d-minipaas",
  /** Where Traefik is published on the host (k3d maps 8080 -> 80). */
  ingressHost: "127.0.0.1",
  ingressPort: Number(process.env.APP_PUBLIC_PORT ?? 8080),
  appDomain: "localhost",
  /** Project CPU quota for the run: room for the 100m test apps, easy to go over on purpose. */
  projectQuotaCpuMillicores: 1000,
} as const;

export const apiBaseUrl = () => `http://127.0.0.1:${E2E.apiPort}`;
export const workerHealthUrl = () => `http://127.0.0.1:${E2E.workerHealthPort}`;
export const webBaseUrl = () => `http://127.0.0.1:${E2E.webPort}`;
