import type { PrismaClient } from "../generated/prisma/client.js";

/** Empties every table (children first via CASCADE). Only use on the test database. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "deployment_jobs", "deployments", "applications", "projects", "users" CASCADE',
  );
}
