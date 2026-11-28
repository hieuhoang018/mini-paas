import type { PrismaClient } from "../generated/prisma/client.js";

/** Empties every table (children first via CASCADE). Only use on the test database. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_events", "jobs", "deployments", "applications", "projects", "users" CASCADE',
  );
}
