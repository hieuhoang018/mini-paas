import type { DeploymentDto } from "@minipaas/contracts";
import { clockUtc } from "@/lib/format/time";
import styles from "./deployment-timeline.module.css";

interface Step {
  label: string;
  at: string | null;
  state: "done" | "current" | "failed" | "todo";
}

/** Queued → Applying → Ready/Failed/Cancelled, from the deployment's own timestamps. */
export function timelineSteps(d: DeploymentDto): Step[] {
  const end = d.status === "FAILED" ? "Failed" : d.status === "CANCELLED" ? "Cancelled" : "Ready";
  const endState: Step["state"] =
    d.status === "READY"
      ? "done"
      : d.status === "FAILED" || d.status === "CANCELLED"
        ? "failed"
        : "todo";
  return [
    { label: "Queued", at: d.createdAt, state: d.status === "QUEUED" ? "current" : "done" },
    {
      label: "Applying",
      at: d.startedAt,
      state:
        d.status === "APPLYING"
          ? "current"
          : d.status === "QUEUED"
            ? "todo"
            : d.startedAt
              ? "done"
              : "todo",
    },
    { label: end, at: d.finishedAt, state: endState },
  ];
}

export function DeploymentTimeline({ deployment }: { deployment: DeploymentDto }) {
  return (
    <ol className={styles.timeline} aria-label="Progress">
      {timelineSteps(deployment).map((step) => (
        <li key={step.label} data-state={step.state}>
          <span className={styles.marker} aria-hidden="true" />
          <span className={styles.label}>{step.label}</span>
          <span className="mono muted small">{step.at ? clockUtc(step.at) : "—"}</span>
        </li>
      ))}
    </ol>
  );
}
