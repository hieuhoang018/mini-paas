import type { V1Deployment, V1Pod } from "@kubernetes/client-node";
import { ANNOTATION_DEPLOYMENT_ID } from "@minipaas/kubernetes";
import { QUOTA_EXCEEDED_MESSAGE, REPLICA_FAILED_CREATE } from "../constants/pod-reasons.js";
import type { DeploymentObservation, PodObservation } from "../types/rollout.types.js";

/** Keeps only the status fields rollout evaluation needs. */
export function toDeploymentObservation(deployment: V1Deployment): DeploymentObservation {
  const status = deployment.status ?? {};
  return {
    generation: deployment.metadata?.generation ?? 0,
    observedGeneration: status.observedGeneration ?? 0,
    desiredReplicas: deployment.spec?.replicas ?? 1,
    replicas: status.replicas ?? 0,
    updatedReplicas: status.updatedReplicas ?? 0,
    readyReplicas: status.readyReplicas ?? 0,
    availableReplicas: status.availableReplicas ?? 0,
    conditions: (status.conditions ?? []).map(({ type, status: s, reason }) => ({
      type,
      status: s,
      ...(reason ? { reason } : {}),
    })),
    // The message is raw cluster output: only this fact is kept, never the text.
    quotaExceeded: (status.conditions ?? []).some(
      (c) =>
        c.type === "ReplicaFailure" &&
        c.status === "True" &&
        c.reason === REPLICA_FAILED_CREATE &&
        (c.message ?? "").includes(QUOTA_EXCEEDED_MESSAGE),
    ),
  };
}

export function toPodObservation(pod: V1Pod): PodObservation {
  const containers = [
    ...(pod.status?.initContainerStatuses ?? []),
    ...(pod.status?.containerStatuses ?? []),
  ];
  return {
    name: pod.metadata?.name ?? "",
    deploymentId: pod.metadata?.annotations?.[ANNOTATION_DEPLOYMENT_ID],
    waitingReasons: containers.flatMap((c) =>
      c.state?.waiting?.reason ? [c.state.waiting.reason] : [],
    ),
    unschedulable: (pod.status?.conditions ?? []).some(
      (c) => c.type === "PodScheduled" && c.status === "False" && c.reason === "Unschedulable",
    ),
  };
}
