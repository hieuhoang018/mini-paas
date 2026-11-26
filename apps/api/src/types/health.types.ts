export type HealthStatus = "ok" | "error";

export interface LivenessReport {
  status: HealthStatus;
}

/** Result of one dependency check, keyed by dependency name in `ReadinessReport.checks`. */
export interface DependencyCheck {
  status: HealthStatus;
  message?: string;
}

export interface ReadinessReport {
  status: HealthStatus;
  checks: Record<string, DependencyCheck>;
}
