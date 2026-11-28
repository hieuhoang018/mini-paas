import type { AuditEventDto } from "@minipaas/contracts";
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
    case "deployment.queued":
      return `${dep(event)} queued`;
    case "deployment.ready":
      return `${dep(event)} reached Ready`;
    case "deployment.failed":
      return `${dep(event)} failed (${code})`;
    default:
      return event.action;
  }
}

/** The user's email for their own actions, "MiniPaaS" for platform outcomes. */
export const describeActor = (event: AuditEventDto): string =>
  event.actor ? event.actor.email : "MiniPaaS";

/** Colour of the event's dot: outcomes by status, requests in the accent colour. */
export function eventTone(event: AuditEventDto): StatusTone | "accent" {
  if (event.action.endsWith(".failed") || event.action.endsWith("_failed")) return "failed";
  if (event.action === "deployment.ready" || event.action.endsWith(".deleted")) return "ok";
  if (event.action.endsWith("deletion_requested")) return "removing";
  return "accent";
}
