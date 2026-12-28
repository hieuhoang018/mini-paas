import { randomBytes } from "node:crypto";
import { createPrismaClient } from "@minipaas/db";
import { resetDatabase, testDatabaseUrl } from "@minipaas/db/testing";
import { createApiClient } from "./api-client.js";
import { E2E, workerHealthUrl } from "./e2e-env.js";
import { pollUntil } from "./poll.js";
import { type PlatformProcess, startProcess } from "./processes.js";

export interface Platform {
  api: ReturnType<typeof createApiClient>;
  processes: PlatformProcess[];
  /** The run's ENV_ENCRYPTION_KEYS, to read stored secrets back (backup check). */
  envKeys: string;
  logs(): string;
  stop(): Promise<void>;
  /** Stops only the worker, e.g. to leave a deploy waiting in the queue. */
  stopWorker(): Promise<void>;
  /** Starts a new worker after stopWorker(); waits until its /health/ready answers 200. */
  startWorker(): Promise<void>;
}

export interface PlatformOptions {
  /** Extra settings for the API, e.g. the GitHub App. */
  apiEnv?: Record<string, string>;
  workerEnv?: Record<string, string>;
}

/** Empties the test DB, then starts the real API and worker against it and the local cluster. */
export async function startPlatform(options: PlatformOptions = {}): Promise<Platform> {
  const databaseUrl = testDatabaseUrl();
  const prisma = createPrismaClient({ connectionString: databaseUrl });
  try {
    await resetDatabase(prisma);
  } finally {
    await prisma.$disconnect();
  }

  // A throwaway key per run, shared by the API (encrypts) and the worker (decrypts).
  const envKeys = `e2e:${randomBytes(32).toString("base64")}`;
  // A small CPU quota, so a deploy over it is easy to provoke; the API and worker share it.
  const quota = { PROJECT_QUOTA_CPU_MILLICORES: String(E2E.projectQuotaCpuMillicores) };
  const apiProcess = startProcess("api", "apps/api/dist/server.js", {
    DATABASE_URL: databaseUrl,
    API_HOST: "127.0.0.1",
    API_PORT: String(E2E.apiPort),
    APP_DOMAIN: E2E.appDomain,
    APP_PUBLIC_PORT: String(E2E.ingressPort),
    DEV_ADMIN_EMAIL: "e2e@localhost",
    KUBE_CONTEXT: E2E.kubeContext,
    LOG_LEVEL: "warn",
    ENV_ENCRYPTION_KEYS: envKeys,
    ...quota,
    ...options.apiEnv,
  });
  const launchWorker = () =>
    startProcess("worker", "apps/worker/dist/main.js", {
      DATABASE_URL: databaseUrl,
      KUBE_CONTEXT: E2E.kubeContext,
      WORKER_POLL_INTERVAL_MS: "500",
      WORKER_HEALTH_PORT: String(E2E.workerHealthPort),
      LOG_LEVEL: "info",
      ENV_ENCRYPTION_KEYS: envKeys,
      ...quota,
      ...options.workerEnv,
    });
  const workerProcess = launchWorker();
  const processes = [apiProcess, workerProcess];
  const stop = async () => {
    await Promise.all(processes.map((p) => p.stop()));
  };

  const api = createApiClient();
  try {
    await Promise.race([
      pollUntil(api.ready, (r) => r.status === "ok", {
        timeoutMs: 20_000,
        intervalMs: 250,
        waitingFor: "the API to become ready",
      }),
      apiProcess.exited,
      workerProcess.exited,
    ]);
  } catch (err) {
    await stop();
    throw err;
  }

  return {
    api,
    processes,
    envKeys,
    async stopWorker() {
      const index = processes.findIndex((p) => p.name === "worker");
      if (index === -1) return;
      await processes[index]!.stop();
      // Keep its logs for diagnostics under another name.
      processes[index] = { ...processes[index]!, name: "worker (stopped)" };
    },
    async startWorker() {
      const worker = launchWorker();
      processes.push(worker);
      await Promise.race([
        pollUntil(
          () =>
            fetch(`${workerHealthUrl()}/health/ready`).then(
              (r) => r.status,
              () => 0,
            ),
          (status) => status === 200,
          { timeoutMs: 30_000, intervalMs: 250, waitingFor: "the restarted worker to be ready" },
        ),
        worker.exited,
      ]);
    },
    logs: () => processes.map((p) => `----- ${p.name} -----\n${p.logs()}`).join("\n"),
    stop,
  };
}
