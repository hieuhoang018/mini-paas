import type { AdminOverviewDto } from "@minipaas/contracts";
import { formatRate } from "@/lib/format/overview";
import { formatDurationMs } from "@/lib/format/time";
import styles from "./overview.module.css";

/** The overview's headline numbers. */
export function StatTiles({ overview }: { overview: AdminOverviewDto }) {
  const { apps, deployments, jobs } = overview;
  const tiles: Array<{ label: string; value: string; note?: string; tone?: string }> = [
    { label: "Projects", value: String(overview.projects) },
    { label: "Apps", value: String(apps.total) },
    { label: "Running", value: String(apps.running) },
    { label: "Failed", value: String(apps.failed), tone: apps.failed > 0 ? "failed" : undefined },
    {
      label: "Success rate",
      value: formatRate(deployments.successRate),
      note: `${deployments.ready + deployments.failed} deploys, ${deployments.days} days`,
    },
    {
      label: "Median deploy",
      value:
        deployments.medianDurationMs === null
          ? "—"
          : formatDurationMs(deployments.medianDurationMs),
      note: "Queued to ready",
    },
    {
      label: "Pending jobs",
      value: String(jobs.pending),
      note: jobs.running > 0 ? `${jobs.running} running` : undefined,
    },
  ];
  return (
    <dl className={styles.tiles}>
      {tiles.map((tile) => (
        <div key={tile.label} className={styles.tile}>
          <dt>{tile.label}</dt>
          <dd className={styles.value} data-tone={tile.tone}>
            {tile.value}
          </dd>
          {tile.note && <dd className="muted small">{tile.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
