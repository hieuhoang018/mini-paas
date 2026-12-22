import { createHmac, randomUUID } from "node:crypto";
import { apiBaseUrl } from "./e2e-env.js";

export interface WorkflowRun {
  installationId: number;
  repository: { id: number; fullName: string };
  runId: number;
  sha: string;
  branch: string;
  message: string;
}

type RunState =
  | { action: "in_progress" }
  | { action: "completed"; conclusion: "success" | "failure" | "cancelled" };

/** A `workflow_run` body as GitHub sends it for a push, with only the fields MiniPaaS reads. */
export function workflowRunPayload(run: WorkflowRun, state: RunState): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    action: state.action,
    installation: { id: run.installationId },
    repository: { id: run.repository.id, full_name: run.repository.fullName },
    workflow_run: {
      id: run.runId,
      run_attempt: 1,
      path: ".github/workflows/minipaas.yml",
      event: "push",
      head_sha: run.sha,
      head_branch: run.branch,
      head_repository: { id: run.repository.id },
      status: state.action,
      conclusion: state.action === "completed" ? state.conclusion : null,
      html_url: `https://github.com/${run.repository.fullName}/actions/runs/${run.runId}`,
      head_commit: { message: run.message },
      run_started_at: now,
      updated_at: now,
    },
  };
}

export interface WebhookDelivery {
  event: string;
  body: Record<string, unknown>;
  secret: string;
  /** Reuse to simulate GitHub redelivering the same event. */
  deliveryId?: string;
}

/** POSTs a delivery signed like GitHub does (HMAC-SHA256 of the exact bytes). */
export async function sendWebhook(delivery: WebhookDelivery) {
  const raw = JSON.stringify(delivery.body);
  const signature = `sha256=${createHmac("sha256", delivery.secret).update(raw).digest("hex")}`;
  const deliveryId = delivery.deliveryId ?? randomUUID();
  const res = await fetch(`${apiBaseUrl()}/api/v1/github/webhooks`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-github-event": delivery.event,
      "x-github-delivery": deliveryId,
      "x-hub-signature-256": signature,
    },
    body: raw,
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, deliveryId };
}
