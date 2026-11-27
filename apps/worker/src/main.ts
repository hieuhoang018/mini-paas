import { createPrismaClient } from "@minipaas/db";
import { createKubernetesGateway } from "./adapters/kubernetes/client-node.gateway.js";
import { loadKubeConfig } from "./adapters/kubernetes/kube-config.js";
import { loadConfig } from "./config/env.js";
import { createWorker } from "./dependencies.js";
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

try {
  await createWorker(prisma, gateway, config, logger).run(shutdown.signal);
} catch (err) {
  logger.error({ err }, "worker crashed");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
