export type HealthStatus = "ok" | "error";

export interface LivenessReport {
  status: HealthStatus;
}

/** Result of one dependency check, keyed by dependency name in `ReadinessReport.checks`. */
export interface DependencyCheck {
  status: HealthStatus;
  latencyMs?: number;
  message?: string;
}

/** A named dependency probe. Must not throw; report failures as `status: "error"`. */
export type HealthCheck = () => Promise<DependencyCheck>;

export interface ReadinessReport {
  status: HealthStatus;
  checks: Record<string, DependencyCheck>;
}
