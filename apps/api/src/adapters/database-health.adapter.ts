import { checkDatabase, type PrismaClient } from "@minipaas/db";
import type { HealthCheck } from "../types/health.types.js";

/** Exposes the database as a readiness check. */
export function databaseHealthCheck(prisma: PrismaClient): HealthCheck {
  return () => checkDatabase(prisma);
}
