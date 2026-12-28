import { HEARTBEAT_STALE_MS } from "../constants/defaults.js";
import type { CheckResult, HealthSnapshot, ReadinessReport } from "../types/health.types.js";

function check(okAt: number | null, now: number, staleMs: number): CheckResult {
  if (okAt === null) return { status: "error", message: "not checked yet" };
  if (now - okAt > staleMs) return { status: "error", message: "no recent success" };
  return { status: "ok" };
}

/** Ready while both the database and the cluster answered within `staleMs`. */
export function workerReadiness(
  snapshot: HealthSnapshot,
  now: number,
  staleMs: number = HEARTBEAT_STALE_MS,
): ReadinessReport {
  const checks = {
    database: check(snapshot.databaseOkAt, now, staleMs),
    kubernetes: check(snapshot.clusterOkAt, now, staleMs),
  };
  const ok = checks.database.status === "ok" && checks.kubernetes.status === "ok";
  return { status: ok ? "ok" : "error", checks };
}
