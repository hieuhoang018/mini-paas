import type { PrismaClient } from "../generated/prisma/client.js";

/** Empties every table (children first via CASCADE). Only use on the test database. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_events", "webhook_deliveries", "jobs", "builds", "deployments", "app_env_vars", "applications", ' +
      '"github_installations", "projects", "sessions", "identities", "invites", "users", "worker_heartbeats" CASCADE',
  );
}
