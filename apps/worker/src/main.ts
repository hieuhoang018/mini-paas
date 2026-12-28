import { createPrismaClient } from "@minipaas/db";
import { loadKubeConfig } from "@minipaas/kubernetes/client";
import { startHealthServer } from "./adapters/http/health-server.js";
import { createKubernetesGateway } from "./adapters/kubernetes/client-node.gateway.js";
import { loadConfig } from "./config/env.js";
import { createWorker, createWorkerHeartbeat } from "./dependencies.js";
import { workerReadiness } from "./services/health.service.js";
import { createLogger } from "./utils/create-logger.js";

const config = loadConfig();
const logger = createLogger(config.logLevel, config.workerId);
const prisma = createPrismaClient({ connectionString: config.databaseUrl });
const gateway = createKubernetesGateway(loadKubeConfig(config.kubeContext));
logger.info({ kubeContext: config.kubeContext }, "using kubectl context");

// SIGINT/SIGTERM stop the loop; a job in progress is released for another attempt.
const shutdown = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info({ signal }, "shutting down");
    shutdown.abort();
  });
}

const heartbeat = createWorkerHeartbeat(prisma, gateway, config, logger);
try {
  const health = await startHealthServer({
    host: config.healthHost,
    port: config.healthPort,
    readiness: () => workerReadiness(heartbeat.snapshot(), Date.now()),
  });
  logger.info({ host: config.healthHost, port: config.healthPort }, "health endpoints listening");
  try {
    await Promise.all([
      heartbeat.run(shutdown.signal),
      createWorker(prisma, gateway, config, logger).run(shutdown.signal),
    ]);
  } finally {
    await new Promise<void>((resolve) => health.close(() => resolve()));
  }
} catch (err) {
  logger.error({ err }, "worker crashed");
  process.exitCode = 1;
  shutdown.abort();
} finally {
  await prisma.$disconnect();
}
