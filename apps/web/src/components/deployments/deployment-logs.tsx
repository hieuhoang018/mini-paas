"use client";

import type { PodLogsDto } from "@minipaas/contracts";
import { RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { isApiError } from "@/lib/api/api-error";
import { getLogs } from "@/lib/api/observability";
import { ErrorNotice } from "../ui/error-notice";
import { LogLines } from "../logs/log-lines";

const TAIL = 200;

/** Container output from this deployment's pods only (matched by deploymentId). */
export function DeploymentLogs({
  applicationId,
  deploymentId,
  live,
}: {
  applicationId: string;
  deploymentId: string;
  /** Refresh faster while the deployment is still in progress. */
  live: boolean;
}) {
  const [pods, setPods] = useState<PodLogsDto[] | null>(null);
  const [previous, setPrevious] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const res = await getLogs(applicationId, { tail: TAIL, previous }, signal);
        setPods(res.pods.filter((p) => p.deploymentId === deploymentId));
        setError(null);
      } catch (err) {
        if (signal.aborted) return;
        setError(isApiError(err) ? err.message : "Couldn't load logs.");
      }
    },
    [applicationId, deploymentId, previous],
  );
  // Pods from a finished deployment may still be serving, so keep reading, just less often.
  usePolling(load, live ? 3000 : 10_000, { immediate: true });

  const lines = pods?.flatMap((p) => p.lines) ?? [];
  const pod = pods?.[0];

  return (
    <section className="stack" aria-labelledby="container-logs-heading">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 id="container-logs-heading" className="section-title">
          Container logs {pod && <span className="mono muted small">{pod.pod}</span>}
        </h2>
        <div className="row">
          <label className="check small">
            <input
              type="checkbox"
              checked={previous}
              onChange={(e) => setPrevious(e.target.checked)}
            />
            Previous container
          </label>
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={() => load(new AbortController().signal)}
          >
            <RefreshCw size={12} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>
      <ErrorNotice message={error} />
      <LogLines
        lines={lines}
        empty={
          pods === null
            ? "Loading logs…"
            : pods.length === 0
              ? "No pods from this deployment are running, so there are no logs to show."
              : previous
                ? "No previous container. It hasn't restarted."
                : "The container hasn't written any output yet."
        }
      />
    </section>
  );
}
