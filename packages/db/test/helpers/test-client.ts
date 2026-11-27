import { createPrismaClient } from "../../src/client/create-prisma-client.js";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { testDatabaseUrl } from "./test-database-url.js";

export function createTestClient(): PrismaClient {
  return createPrismaClient({ connectionString: testDatabaseUrl() });
}

/** Empties every table (children first via CASCADE). */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "deployment_jobs", "deployments", "applications", "projects", "users" CASCADE',
  );
}
