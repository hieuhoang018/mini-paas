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
    createdAt: created ? new Date(created).toISOString() : null,
  };
}
