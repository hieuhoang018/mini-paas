import type { PrismaClient } from "../generated/prisma/client.js";
import type { DatabaseHealth } from "../types/database.types.js";

/** Runs `SELECT 1`. Never throws; failures come back as `status: "error"`. */
export async function checkDatabase(prisma: PrismaClient): Promise<DatabaseHealth> {
  const started = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", latencyMs: Math.round(performance.now() - started) };
  } catch {
    // The raw error can contain host/user details, so return a generic message.
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - started),
      message: "database unreachable",
    };
  }
}
