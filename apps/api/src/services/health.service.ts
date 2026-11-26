import type { LivenessReport, ReadinessReport } from "../types/health.types.js";

export function getLiveness(): LivenessReport {
  return { status: "ok" };
}

/** M0 has no dependencies. M1 adds a PostgreSQL check here. */
export async function getReadiness(): Promise<ReadinessReport> {
  const checks: ReadinessReport["checks"] = {};
  const healthy = Object.values(checks).every((check) => check.status === "ok");
  return { status: healthy ? "ok" : "error", checks };
}
