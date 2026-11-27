import type {
  DependencyCheck,
  HealthCheck,
  LivenessReport,
  ReadinessReport,
} from "../types/health.types.js";

export function getLiveness(): LivenessReport {
  return { status: "ok" };
}

/** Runs all checks in parallel. Ready only if every check is ok. */
export async function getReadiness(checks: Record<string, HealthCheck>): Promise<ReadinessReport> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]): Promise<[string, DependencyCheck]> => {
      try {
        return [name, await check()];
      } catch {
        // Checks shouldn't throw, but a buggy one must not crash the endpoint.
        return [name, { status: "error", message: "check failed" }];
      }
    }),
  );
  const results = Object.fromEntries(entries);
  const healthy = entries.every(([, result]) => result.status === "ok");
  return { status: healthy ? "ok" : "error", checks: results };
}
