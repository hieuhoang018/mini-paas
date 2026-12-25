import type { AuditEventDto } from "@minipaas/contracts";
import { notDeployedReason } from "./builds";
import { shortSha } from "./commits";
import { describeEnvChange } from "./env-vars";
import { shortDeploymentId } from "./ids";
import type { StatusTone } from "./status";

const meta = (event: AuditEventDto, key: string): string | undefined => {
  const value = (event.metadata as Record<string, unknown> | null)?.[key];
  return typeof value === "string" ? value : undefined;
};

const dep = (event: AuditEventDto) =>
  event.deploymentId ? `Deployment ${shortDeploymentId(event.deploymentId)}` : "Deployment";

/** One plain sentence per event. */
export function describeEvent(event: AuditEventDto): string {
  const slug = meta(event, "slug");
  const code = meta(event, "errorCode") ?? "unknown error";
  switch (event.action) {
    case "project.created":
      return `Project ${meta(event, "name") ?? slug ?? ""} created`.replace("  ", " ");
    case "project.deletion_requested":
      return "Project deletion requested";
    case "project.deleted":
      return "Project and namespace deleted";
    case "project.deletion_failed":
      return `Project deletion failed (${code})`;
    case "application.created":
      return `Application ${meta(event, "name") ?? slug ?? ""} created`.replace("  ", " ");
    case "application.deletion_requested":
      return "Application deletion requested";
    case "application.deleted":
      return `Application ${slug ?? ""} deleted`.replace("  ", " ");
    case "application.deletion_failed":
      return `Application deletion failed (${code})`;
    case "application.env_updated":
      return describeEnvChange(event.metadata as Record<string, unknown> | null);
    case "deployment.queued": {
      const commit = meta(event, "commitSha");
      return commit
        ? `${dep(event)} queued for commit ${shortSha(commit)}`
        : `${dep(event)} queued`;
    }
    case "deployment.ready":
      return `${dep(event)} reached Ready`;
    case "deployment.failed":
      return `${dep(event)} failed (${code})`;
    case "github.installation_linked":
      return `GitHub account ${meta(event, "account") ?? ""} connected`.replace("  ", " ");
    case "github.installation_removed":
      return "GitHub App uninstalled";
    case "github.installation_suspended":
      return "GitHub App suspended";
    case "github.installation_unsuspended":
      return "GitHub App unsuspended";
    case "build.succeeded":
      return `Build of ${commitOf(event)} succeeded`;
    case "build.failed":
      return `Build of ${commitOf(event)} failed`;
    case "build.cancelled":
      return `Build of ${commitOf(event)} cancelled`;
    case "build.not_deployed":
      return `Build of ${commitOf(event)} not deployed (${notDeployedReason(meta(event, "reason") ?? "INTERNAL_ERROR").label.toLowerCase()})`;
    default:
      return event.action;
  }
}

const commitOf = (event: AuditEventDto) => {
  const sha = meta(event, "commitSha");
  return sha ? `commit ${shortSha(sha)}` : "a commit";
};

/** Events GitHub's webhooks caused (no MiniPaaS user acted). */
const FROM_GITHUB = new Set([
  "build.succeeded",
  "build.failed",
  "build.cancelled",
  "github.installation_removed",
  "github.installation_suspended",
  "github.installation_unsuspended",
]);

/** The user's name for their own actions, "GitHub" for webhook events, else "MiniPaaS". */
export const describeActor = (event: AuditEventDto): string =>
  event.actor ? event.actor.name : FROM_GITHUB.has(event.action) ? "GitHub" : "MiniPaaS";

/** Colour of the event's dot: outcomes by status, requests in the accent colour. */
export function eventTone(event: AuditEventDto): StatusTone | "accent" {
  if (event.action.endsWith(".failed") || event.action.endsWith("_failed")) return "failed";
  if (event.action === "build.not_deployed") return "failed";
  if (
    event.action === "deployment.ready" ||
    event.action === "build.succeeded" ||
    event.action.endsWith(".deleted")
  ) {
    return "ok";
  }
  if (event.action.endsWith("deletion_requested")) return "removing";
  return "accent";
}
