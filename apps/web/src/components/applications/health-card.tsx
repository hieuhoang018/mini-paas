"use client";

import type { AppRuntimeDto, ApplicationDto, RuntimePodDto } from "@minipaas/contracts";
import { CheckCircle2, CircleAlert, CloudOff, Loader2 } from "lucide-react";
import { useCallback, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { isApiError } from "@/lib/api/api-error";
import { getRuntime } from "@/lib/api/observability";
import { shortImage } from "@/lib/format/commits";
import { formatResources } from "@/lib/format/resources";
import { redeployImage } from "@/lib/format/source";
import { timeAgo } from "@/lib/format/time";
import { Skeleton } from "../ui/skeleton";
import styles from "./health-card.module.css";

const POLL_MS = 4000;

type PodState = { label: string; tone: "ok" | "progress" | "failed" };

export function podState(pod: RuntimePodDto): PodState {
  if (pod.ready) return { label: "Ready", tone: "ok" };
  if (pod.reason) return { label: pod.reason, tone: "failed" };
  return { label: pod.phase === "Running" ? "Starting" : pod.phase, tone: "progress" };
}

/** Live replicas from the cluster, refreshed every few seconds. */
export function HealthCard({ app }: { app: ApplicationDto }) {
  const [runtime, setRuntime] = useState<AppRuntimeDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (signal: AbortSignal) => {
      try {
        setRuntime(await getRuntime(app.id, signal));
        setError(null);
      } catch (err) {
        if (signal.aborted) return;
        setError(isApiError(err) ? err.message : "Live status is unavailable right now.");
      }
    },
    [app.id],
  );
  usePolling(refresh, POLL_MS, { immediate: true });

  const ready = runtime?.readyReplicas ?? 0;
  const desired = runtime?.desiredReplicas ?? app.replicas;
  const healthy = runtime !== null && ready >= desired && desired > 0;

  return (
    <section className="card" aria-labelledby="health-heading">
      <div className="card-head">
        <h2 id="health-heading" className="section-title row">
          {healthy ? (
            <CheckCircle2 size={16} color="var(--ok)" aria-hidden="true" />
          ) : (
            <CircleAlert size={16} color="var(--text-muted)" aria-hidden="true" />
          )}
          Application health
        </h2>
        {runtime && (
          <span
            className="mono small"
            style={{ color: healthy ? "var(--ok)" : "var(--text-muted)" }}
          >
            {ready}/{desired} {desired === 1 ? "replica" : "replicas"} ready
          </span>
        )}
      </div>

      {error && (
        <p className="notice" data-tone="progress" role="status" style={{ marginBottom: 16 }}>
          <CloudOff size={16} aria-hidden="true" />
          <span>
            {error} {runtime && "Showing the last known state."}
          </span>
        </p>
      )}

      <dl className="facts">
        <div>
          <dt>Current image</dt>
          <dd className="mono" title={redeployImage(app) ?? app.image}>
            {redeployImage(app) ? shortImage(redeployImage(app)!) : "No build deployed yet"}
          </dd>
        </div>
        <div>
          <dt>Exposed port</dt>
          <dd className="mono">{app.containerPort}/tcp</dd>
        </div>
        <div>
          <dt>Resources</dt>
          <dd className="mono">{formatResources(app.resources)}</dd>
        </div>
      </dl>

      <hr className="divider" />
      <p className="label" style={{ margin: "0 0 8px" }}>
        Replicas ({app.replicas})
      </p>
      {!runtime && !error ? (
        <Skeleton height={36} />
      ) : runtime && runtime.pods.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>
          Nothing is running on the cluster for this app.
        </p>
      ) : (
        <ul className={styles.pods}>
          {runtime?.pods.map((pod) => {
            const state = podState(pod);
            return (
              <li key={pod.name}>
                <span className="dot" data-tone={state.tone} aria-hidden="true" />
                <code className={styles.name}>{pod.name}</code>
                <span className={styles.state} data-tone={state.tone}>
                  {state.tone === "progress" && (
                    <Loader2 size={12} className="spin" aria-hidden="true" />
                  )}
                  {state.label} · {pod.restartCount}{" "}
                  {pod.restartCount === 1 ? "restart" : "restarts"}
                </span>
                {pod.createdAt && (
                  <span className="mono muted small" suppressHydrationWarning>
                    {timeAgo(pod.createdAt)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
