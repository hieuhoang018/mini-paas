import { createPrismaClient } from "@minipaas/db";
import { databaseHealthCheck } from "./adapters/database-health.adapter.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createServices } from "./dependencies.js";
import { createUserRepository } from "./repositories/user.repository.js";
import { ensureDevAdmin } from "./services/dev-user.service.js";
import { registerGracefulShutdown } from "./utils/graceful-shutdown.js";

const config = loadConfig();
const prisma = createPrismaClient({ connectionString: config.databaseUrl });

// Local dev auth: every request acts as this admin (see config/env.ts for the guard rails).
const devAdmin = await ensureDevAdmin(createUserRepository(prisma), config.devAdminEmail);

const app = buildApp({
  fastify: { logger: { level: config.logLevel } },
  healthChecks: { database: databaseHealthCheck(prisma) },
  api: { services: createServices(prisma, config), resolveUser: async () => devAdmin },
});
app.addHook("onClose", () => prisma.$disconnect());
registerGracefulShutdown(app);

try {
  await app.listen({ host: config.host, port: config.port });
  app.log.warn({ user: devAdmin.email }, "dev auth: all requests act as the local admin");
} catch (err) {
  app.log.error(err, "failed to start");
  process.exit(1);
}
