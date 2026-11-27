import { createPrismaClient } from "../../src/client/create-prisma-client.js";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { testDatabaseUrl } from "../../src/testing/test-database-url.js";

export { resetDatabase } from "../../src/testing/reset-database.js";

export function createTestClient(): PrismaClient {
  return createPrismaClient({ connectionString: testDatabaseUrl() });
}
