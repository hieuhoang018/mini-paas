import { existsSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { migrateTestDatabase } from "@minipaas/db/testing";
import { coreApi } from "./cluster.js";
import { E2E } from "./e2e-env.js";

const ENTRY_POINTS = [
  "apps/api/dist/server.js",
  "apps/worker/dist/main.js",
  // `next build` output, served by the dashboard spec.
  "apps/web/.next/BUILD_ID",
];

/** Fails fast with a clear message when a prerequisite is missing, instead of timing out later. */
export default async function setup(): Promise<void> {
  const missing = ENTRY_POINTS.filter((entry) => !existsSync(join(E2E.repoRoot, entry)));
  if (missing.length > 0) {
    throw new Error(`Missing ${missing.join(", ")}. Run \`pnpm build\` first.`);
  }

  try {
    await coreApi().readNamespace({ name: "kube-system" });
  } catch (err) {
    throw new Error(`Cluster "${E2E.kubeContext}" is unreachable (run \`pnpm cluster:up\`)`, {
      cause: err,
    });
  }

  await assertPortOpen(E2E.ingressHost, E2E.ingressPort, "Traefik (k3d load balancer)");
  migrateTestDatabase();
}

function assertPortOpen(host: string, port: number, what: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port, timeout: 2_000 });
    socket.once("connect", () => {
      socket.destroy();
      resolve();
    });
    const fail = () => {
      socket.destroy();
      reject(new Error(`${what} is not listening on ${host}:${port} (run \`pnpm cluster:up\`)`));
    };
    socket.once("timeout", fail);
    socket.once("error", fail);
  });
}
