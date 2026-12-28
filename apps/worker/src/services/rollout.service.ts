import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import {
  CRASH_REASONS,
  IMAGE_PULL_FAILURE_REASONS,
  INVALID_IMAGE_REASONS,
  PROGRESS_DEADLINE_EXCEEDED,
} from "../constants/pod-reasons.js";
import type { DeploymentFailure } from "../types/failure.types.js";
import type {
  DeploymentObservation,
  PodObservation,
  RolloutObservation,
  RolloutStall,
  RolloutVerdict,
} from "../types/rollout.types.js";

/**
 * Decides whether a rollout is done, failed, or still progressing, from observed cluster state.
 * Only pods of `deploymentId` count: old-revision pods keep serving and are not failures.
 */
export function evaluateRollout(obs: RolloutObservation, deploymentId: string): RolloutVerdict {
  const pods = obs.pods.filter((pod) => pod.deploymentId === deploymentId);

  const podFailure = detectPodFailure(pods);
  if (podFailure) return { state: "failed", failure: podFailure };

  const deployment = obs.deployment;
  if (!deployment) return { state: "progressing" };

  const stall = stallOf(pods, deployment);
  if (deadlineExceeded(deployment)) {
    return { state: "failed", failure: rolloutTimeoutFailure(stall) };
  }
  if (isRolledOut(deployment)) return { state: "ready" };

  // A quota refusal can clear by itself (another app's rollout finishing), so it only fails
  // the deploy once the rollout times out.
  return stall
    ? { state: "progressing", hint: STALL_HINTS[stall], stall }
    : { state: "progressing" };
}

const STALL_HINTS: Record<RolloutStall, string> = {
  crashing: "container is crashing",
  quota: "project quota is used up",
};

/** Failure for a rollout that ran out of time (Kubernetes' deadline or the worker's own). */
export function rolloutTimeoutFailure(stall?: RolloutStall): DeploymentFailure {
  if (stall === "quota") {
    return {
      code: "QUOTA_EXCEEDED",
      safeMessage: FAILURE_MESSAGES.quotaExceeded,
      retryable: false,
    };
  }
  return {
    code: "ROLLOUT_TIMEOUT",
    safeMessage: stall === "crashing" ? FAILURE_MESSAGES.crashing : FAILURE_MESSAGES.neverReady,
    retryable: false,
  };
}

function stallOf(pods: PodObservation[], d: DeploymentObservation): RolloutStall | undefined {
  if (d.quotaExceeded) return "quota";
  if (pods.some((pod) => pod.waitingReasons.some((r) => CRASH_REASONS.has(r)))) return "crashing";
  return undefined;
}

function detectPodFailure(pods: PodObservation[]): DeploymentFailure | undefined {
  const reasons = pods.flatMap((pod) => pod.waitingReasons);
  if (reasons.some((r) => INVALID_IMAGE_REASONS.has(r))) {
    return { code: "INVALID_IMAGE", safeMessage: FAILURE_MESSAGES.invalidImage, retryable: false };
  }
  // ErrImagePull alone can be a registry hiccup; ImagePullBackOff means it kept failing.
  if (reasons.some((r) => IMAGE_PULL_FAILURE_REASONS.has(r))) {
    return { code: "IMAGE_PULL_FAILED", safeMessage: FAILURE_MESSAGES.imagePull, retryable: false };
  }
  if (pods.some((pod) => pod.unschedulable)) {
    return {
      code: "INSUFFICIENT_RESOURCES",
      safeMessage: FAILURE_MESSAGES.unschedulable,
      retryable: false,
    };
  }
  return undefined;
}

function deadlineExceeded(d: DeploymentObservation): boolean {
  return d.conditions.some(
    (c) =>
      c.type === "Progressing" && c.status === "False" && c.reason === PROGRESS_DEADLINE_EXCEEDED,
  );
}

/** Same checks as `kubectl rollout status`, plus old pods gone so traffic only hits the new revision. */
function isRolledOut(d: DeploymentObservation): boolean {
  return (
    d.observedGeneration >= d.generation &&
    d.updatedReplicas >= d.desiredReplicas &&
    d.readyReplicas >= d.desiredReplicas &&
    d.availableReplicas >= d.desiredReplicas &&
    d.replicas <= d.desiredReplicas
  );
}
