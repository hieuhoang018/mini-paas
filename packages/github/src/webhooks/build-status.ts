import type { BuildStatus } from "../types/webhook.types.js";

const FAILED = new Set(["failure", "timed_out", "startup_failure", "action_required"]);

/**
 * Maps a workflow run's status and conclusion to a build status. Only "success" passes;
 * anything else that finished without failing (cancelled, skipped, neutral, stale) is
 * CANCELLED, so it can never deploy.
 */
export function toBuildStatus(status: string, conclusion: string | null): BuildStatus {
  if (status === "completed") {
    if (conclusion === "success") return "SUCCEEDED";
    return conclusion && FAILED.has(conclusion) ? "FAILED" : "CANCELLED";
  }
  return status === "in_progress" ? "IN_PROGRESS" : "QUEUED";
}
