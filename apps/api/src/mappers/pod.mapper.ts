import type { V1Pod } from "@kubernetes/client-node";
import { ANNOTATION_DEPLOYMENT_ID } from "@minipaas/kubernetes";
import type { PodSummary } from "../types/cluster.types.js";

export function toPodSummary(pod: V1Pod): PodSummary {
  const containers = pod.status?.containerStatuses ?? [];
  const created = pod.metadata?.creationTimestamp;
  return {
    name: pod.metadata?.name ?? "",
    deploymentId: pod.metadata?.annotations?.[ANNOTATION_DEPLOYMENT_ID] ?? null,
    phase: pod.status?.phase ?? "Unknown",
    ready: containers.length > 0 && containers.every((c) => c.ready),
    restartCount: containers.reduce((sum, c) => sum + c.restartCount, 0),
    reason: unhealthyReason(pod),
    createdAt: created ? new Date(created).toISOString() : null,
  };
}

/** The most useful "why": a container stuck waiting, else how the last one ended (if badly). */
function unhealthyReason(pod: V1Pod): string | null {
  const containers = pod.status?.containerStatuses ?? [];
  for (const c of containers) {
    if (c.state?.waiting?.reason) return c.state.waiting.reason;
  }
  for (const c of containers) {
    const last = c.lastState?.terminated;
    if (last?.reason && last.reason !== "Completed") return last.reason;
  }
  const unschedulable = pod.status?.conditions?.find(
    (c) => c.type === "PodScheduled" && c.status === "False",
  );
  return unschedulable?.reason ?? null;
}
