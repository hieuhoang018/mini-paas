import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@minipaas/db";
import { databaseHealthCheck } from "../../src/adapters/database-health.adapter.js";

describe("databaseHealthCheck", () => {
  it("reports ok when SELECT 1 succeeds", async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]) };
    const result = await databaseHealthCheck(prisma as unknown as PrismaClient)();
    expect(result.status).toBe("ok");
  });

  it("reports an error without the raw message when the query fails", async () => {
    const prisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error("password authentication failed for user x")),
    };
    const result = await databaseHealthCheck(prisma as unknown as PrismaClient)();
    expect(result).toMatchObject({ status: "error", message: "database unreachable" });
  });
});
