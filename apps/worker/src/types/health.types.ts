/** What the heartbeat last managed to do, in epoch milliseconds (null: never yet). */
export interface HealthSnapshot {
  startedAt: number;
  /** The last heartbeat row written to the database. */
  databaseOkAt: number | null;
  /** The last successful call to the Kubernetes API. */
  clusterOkAt: number | null;
}

export interface CheckResult {
  status: "ok" | "error";
  /** Safe to show: no hostnames, errors, or stack traces. */
  message?: string;
}

/** Same shape as the API's /health/ready. */
export interface ReadinessReport {
  status: "ok" | "error";
  checks: { database: CheckResult; kubernetes: CheckResult };
}
