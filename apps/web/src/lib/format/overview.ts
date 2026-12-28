import type { DeploymentDayDto, JobKindDto, JobStatusDto } from "@minipaas/contracts";
import type { StatusView } from "./status";

const JOB_KIND: Record<JobKindDto, string> = {
  DEPLOY: "Deploy",
  DEPLOY_BUILD: "Build deploy",
  DELETE_APPLICATION: "Delete app",
  DELETE_PROJECT: "Delete project",
};

export const jobKindLabel = (kind: JobKindDto) => JOB_KIND[kind];

/** A pending job with an error code is waiting to try again. */
export function jobStatusView(status: JobStatusDto, lastErrorCode: string | null): StatusView {
  switch (status) {
    case "PENDING":
      return lastErrorCode
        ? { label: "Retrying", tone: "progress" }
        : { label: "Queued", tone: "progress" };
    case "CLAIMED":
      return { label: "Running", tone: "progress" };
    case "DONE":
      return { label: "Done", tone: "ok" };
    case "FAILED":
      return { label: "Failed", tone: "failed" };
  }
}

/** "96.4%", or "—" when nothing finished. */
export function formatRate(rate: number | null): string {
  if (rate === null) return "—";
  return `${Number((rate * 100).toFixed(1))}%`;
}

/** "Dec 28" from "2026-12-28" (a UTC day). */
export function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Top of the chart's scale: the busiest day, at least 1 so empty charts still draw. */
export const chartMax = (days: readonly DeploymentDayDto[]) =>
  Math.max(1, ...days.map((d) => d.ready + d.failed));

/** "3 ready, 1 failed" */
export const dayText = (d: DeploymentDayDto) => `${d.ready} ready, ${d.failed} failed`;
