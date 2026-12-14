import { signWebhookPayload } from "@minipaas/github";
import { GH_INSTALLATION_ID, HELLO_REPO, WEBHOOK_SECRET } from "./fake-github.js";

export const RUN_ID = 9_876_543_210;
export const SHA = "4f0c1b2a3d4e5f60718293a4b5c6d7e8f9012345";

/** A `workflow_run` body shaped like GitHub's (trimmed). */
export function workflowRun(
  overrides: {
    action?: string;
    run?: Record<string, unknown>;
    repository?: Record<string, unknown>;
  } = {},
) {
  const repository = {
    id: Number(HELLO_REPO.id),
    full_name: HELLO_REPO.fullName,
    ...overrides.repository,
  };
  return {
    action: overrides.action ?? "completed",
    installation: { id: Number(GH_INSTALLATION_ID) },
    repository,
    workflow_run: {
      id: RUN_ID,
      run_attempt: 1,
      path: ".github/workflows/minipaas.yml",
      event: "push",
      head_sha: SHA,
      head_branch: "main",
      head_repository: { id: repository.id },
      status: "completed",
      conclusion: "success",
      html_url: `https://github.com/octo/hello/actions/runs/${RUN_ID}`,
      head_commit: { message: "Add health endpoint\n\nbody" },
      run_started_at: "2026-12-14T09:00:00Z",
      updated_at: "2026-12-14T09:02:30Z",
      ...overrides.run,
    },
  };
}

/** Run stages as GitHub sends them. */
export const runRequested = () =>
  workflowRun({ action: "requested", run: { status: "queued", conclusion: null } });
export const runInProgress = () =>
  workflowRun({ action: "in_progress", run: { status: "in_progress", conclusion: null } });
export const runCompleted = (conclusion = "success") => workflowRun({ run: { conclusion } });

export const installationEvent = (action: string, suspendedAt: string | null = null) => ({
  action,
  installation: {
    id: Number(GH_INSTALLATION_ID),
    account: { login: "octo", type: "User" },
    suspended_at: suspendedAt,
  },
});

let delivery = 0;
/** Headers and body for a signed delivery. A new delivery id each call unless given. */
export function signed(
  event: string,
  payload: unknown,
  deliveryId = `d-${(delivery += 1)}-${Date.now()}`,
) {
  const body = JSON.stringify(payload);
  return {
    body,
    headers: {
      "content-type": "application/json",
      "x-github-event": event,
      "x-github-delivery": deliveryId,
      "x-hub-signature-256": signWebhookPayload(WEBHOOK_SECRET, body),
    },
  };
}
