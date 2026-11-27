import { createPrismaClient } from "@minipaas/db";
import { databaseHealthCheck } from "./adapters/database-health.adapter.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { registerGracefulShutdown } from "./utils/graceful-shutdown.js";

const config = loadConfig();
const prisma = createPrismaClient({ connectionString: config.databaseUrl });

const app = buildApp({
  fastify: { logger: { level: config.logLevel } },
  healthChecks: { database: databaseHealthCheck(prisma) },
});
app.addHook("onClose", () => prisma.$disconnect());
registerGracefulShutdown(app);

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err, "failed to start");
  process.exit(1);
}
