import type { WorkflowRunEvent } from "@minipaas/github";
import type { WebhookOutcome } from "../types/webhook.types.js";

const ACTIONS = new Set(["requested", "in_progress", "completed"]);
/** Runs started by a push to the branch, or by hand on it. Never pull requests. */
const TRIGGERS = new Set(["push", "workflow_dispatch"]);

/**
 * Why a workflow run can't be a build, or null when it can. Fork runs are rejected even on a
 * matching branch name: their commit isn't in the app's repository.
 */
export function workflowRunIgnoreReason(event: WorkflowRunEvent): WebhookOutcome | null {
  if (!ACTIONS.has(event.action)) return "ignored_action";
  if (!TRIGGERS.has(event.run.triggerEvent)) return "ignored_trigger";
  if (event.run.headRepositoryId !== event.repository.id) return "ignored_fork";
  if (!event.run.headBranch) return "ignored_branch";
  return null;
}
