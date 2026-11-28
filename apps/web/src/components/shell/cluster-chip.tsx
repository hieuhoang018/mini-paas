"use client";

import type { ClusterStatusDto } from "@minipaas/contracts";
import { useCallback, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { getClusterStatus } from "@/lib/api/platform";
import styles from "./sidebar.module.css";

const LABELS: Record<ClusterStatusDto["status"], { text: string; tone: string }> = {
  reachable: { text: "Cluster reachable", tone: "ok" },
  unreachable: { text: "Cluster unreachable", tone: "failed" },
  not_configured: { text: "No cluster configured", tone: "neutral" },
};

/** Whether the platform can reach Kubernetes; checked every 15s. */
export function ClusterChip() {
  const [status, setStatus] = useState<ClusterStatusDto["status"] | "unknown">("unknown");
  const refresh = useCallback(async (signal: AbortSignal) => {
    try {
      setStatus((await getClusterStatus(signal)).status);
    } catch {
      if (!signal.aborted) setStatus("unknown");
    }
  }, []);
  usePolling(refresh, 15_000, { immediate: true });

  const view =
    status === "unknown" ? { text: "Checking cluster…", tone: "neutral" } : LABELS[status];
  return (
    <p className={styles.cluster} data-tone={view.tone} role="status">
      <span className="dot" data-tone={view.tone} aria-hidden="true" />
      {view.text}
    </p>
  );
}
