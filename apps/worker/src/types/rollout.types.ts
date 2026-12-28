import type { DeploymentFailure } from "./failure.types.js";

export interface ConditionObservation {
  type: string;
  status: string;
  reason?: string;
}

/** The parts of a Kubernetes Deployment's status that decide rollout progress. */
export interface DeploymentObservation {
  generation: number;
  observedGeneration: number;
  desiredReplicas: number;
  /** All pods, old and new revision. */
  replicas: number;
  updatedReplicas: number;
  readyReplicas: number;
  availableReplicas: number;
  conditions: ConditionObservation[];
  /** True when Kubernetes refused to create pods because the namespace quota is used up. */
  quotaExceeded: boolean;
}

export interface PodObservation {
  name: string;
  /** Value of the deployment-id annotation, so old-revision pods can be ignored. */
  deploymentId: string | undefined;
  /** `state.waiting.reason` of each container, e.g. ImagePullBackOff, CrashLoopBackOff. */
  waitingReasons: string[];
  /** True when the scheduler reported the pod as Unschedulable. */
  unschedulable: boolean;
}

export interface RolloutObservation {
  /** Null when the Deployment doesn't exist (yet). */
  deployment: DeploymentObservation | null;
  pods: PodObservation[];
}

/** Why a rollout isn't moving, used to explain a timeout. */
export type RolloutStall = "crashing" | "quota";

export type RolloutVerdict =
  | { state: "progressing"; hint?: string; stall?: RolloutStall }
  | { state: "ready" }
  | { state: "failed"; failure: DeploymentFailure };
