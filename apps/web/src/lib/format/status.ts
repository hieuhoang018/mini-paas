import type { ApplicationStatus, DeploymentStatus, ProjectStatus } from "@minipaas/contracts";

/** Visual meaning of a status; each tone maps to one semantic colour in globals.css. */
export type StatusTone = "ok" | "progress" | "failed" | "neutral" | "removing";

export interface StatusView {
  label: string;
  tone: StatusTone;
}

const APPLICATION: Record<ApplicationStatus, StatusView> = {
  NOT_DEPLOYED: { label: "Not deployed", tone: "neutral" },
  DEPLOYING: { label: "Deploying", tone: "progress" },
  RUNNING: { label: "Running", tone: "ok" },
  FAILED: { label: "Failed", tone: "failed" },
  DELETING: { label: "Deleting", tone: "removing" },
};

const DEPLOYMENT: Record<DeploymentStatus, StatusView> = {
  QUEUED: { label: "Queued", tone: "progress" },
  APPLYING: { label: "Applying", tone: "progress" },
  READY: { label: "Ready", tone: "ok" },
  FAILED: { label: "Failed", tone: "failed" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

const PROJECT: Record<ProjectStatus, StatusView> = {
  ACTIVE: { label: "Active", tone: "ok" },
  DELETING: { label: "Deleting", tone: "removing" },
};

export const applicationStatus = (status: ApplicationStatus) => APPLICATION[status];
export const deploymentStatus = (status: DeploymentStatus) => DEPLOYMENT[status];
export const projectStatus = (status: ProjectStatus) => PROJECT[status];

/** A deployment still being worked on by the worker. */
export const isActiveDeployment = (status: DeploymentStatus) =>
  status === "QUEUED" || status === "APPLYING";

/** "2 Running, 1 Failed" for a set of app statuses, in a stable order. */
export function summarizeStatuses(statuses: ApplicationStatus[]): string {
  const order: ApplicationStatus[] = ["RUNNING", "DEPLOYING", "FAILED", "NOT_DEPLOYED", "DELETING"];
  return order
    .map((s) => [s, statuses.filter((x) => x === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${APPLICATION[s].label}`)
    .join(", ");
}
