import type { ClusterStatusDto, WorkerStatusDto } from "@minipaas/contracts";
import { RelativeTime } from "../ui/relative-time";
import { StatusBadge } from "../ui/status-badge";
import styles from "./overview.module.css";

const CLUSTER: Record<
  ClusterStatusDto["status"],
  { label: string; tone: "ok" | "failed" | "neutral" }
> = {
  reachable: { label: "Reachable", tone: "ok" },
  unreachable: { label: "Unreachable", tone: "failed" },
  not_configured: { label: "Not configured", tone: "neutral" },
};

/** The cluster as the API sees it, and each worker's last heartbeat. */
export function WorkersCard({
  cluster,
  workers,
}: {
  cluster: ClusterStatusDto | null;
  workers: WorkerStatusDto[];
}) {
  const online = workers.filter((w) => w.online);
  return (
    <section className="card" aria-labelledby="workers-heading">
      <h2 id="workers-heading" className="section-title" style={{ marginBottom: 16 }}>
        Cluster and workers
      </h2>
      <ul className={styles.list}>
        <li>
          <span>Cluster (from the API)</span>
          {cluster ? (
            <StatusBadge {...CLUSTER[cluster.status]} />
          ) : (
            <StatusBadge label="Unknown" tone="neutral" />
          )}
        </li>
        {workers.map((worker) => (
          <li key={worker.id}>
            <span className="mono small" title={worker.id}>
              {worker.id}
            </span>
            <span className="row" style={{ gap: 8 }}>
              <span className="muted small">
                <RelativeTime iso={worker.lastSeenAt} />
              </span>
              <StatusBadge
                {...(!worker.online
                  ? { label: "Offline", tone: "neutral" }
                  : worker.clusterOk
                    ? { label: "Online", tone: "ok" }
                    : { label: "No cluster", tone: "failed" })}
              />
            </span>
          </li>
        ))}
      </ul>
      {online.length === 0 && (
        <p className="notice" data-tone="failed" role="status" style={{ marginTop: 16 }}>
          <span>
            No worker is running, so deploys and deletions wait in the queue. Start one with{" "}
            <code>pnpm --filter @minipaas/worker dev</code>.
          </span>
        </p>
      )}
    </section>
  );
}
