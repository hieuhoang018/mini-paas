import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../../src/client/create-prisma-client.js";
import { checkDatabase } from "../../src/health/check-database.js";
import { createTestClient } from "../helpers/test-client.js";

describe("checkDatabase", () => {
  const prisma = createTestClient();
  afterAll(() => prisma.$disconnect());

  it("reports ok for a reachable database", async () => {
    const health = await checkDatabase(prisma);
    expect(health.status).toBe("ok");
    expect(health.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("reports an error, without leaking the URL, when the database is unreachable", async () => {
    const secret = "s3cret-password";
    const broken = createPrismaClient({
      // Port 1 on loopback refuses connections immediately.
      connectionString: `postgresql://minipaas:${secret}@127.0.0.1:1/nope`,
      connectionTimeoutMs: 1_000,
    });
    try {
      const health = await checkDatabase(broken);
      expect(health.status).toBe("error");
      expect(JSON.stringify(health)).not.toContain(secret);
    } finally {
      await broken.$disconnect();
    }
  });
});
