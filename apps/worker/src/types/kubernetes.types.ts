import type { AppResources } from "@minipaas/kubernetes";
import type { RolloutObservation } from "./rollout.types.js";

/** Cluster access the worker needs. The real one wraps @kubernetes/client-node; tests use a fake. */
export interface KubernetesGateway {
  /** Server-side applies every object (namespace first). Idempotent. */
  apply(resources: AppResources): Promise<void>;
  observeRollout(
    namespace: string,
    name: string,
    applicationId: string,
  ): Promise<RolloutObservation>;
}
