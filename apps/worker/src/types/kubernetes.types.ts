import type { AppResources } from "@minipaas/kubernetes";
import type { RolloutObservation } from "./rollout.types.js";

/** Cluster access the worker needs. The real one wraps @kubernetes/client-node; tests use a fake. */
export interface KubernetesGateway {
  /** Resolves when the Kubernetes API answers (reads its version). */
  ping(): Promise<void>;
  /** Server-side applies every object (namespace first). Idempotent. */
  apply(resources: AppResources): Promise<void>;
  observeRollout(
    namespace: string,
    name: string,
    applicationId: string,
  ): Promise<RolloutObservation>;
  /**
   * Deletes the app's Ingress, Service, Deployment, and variables Secret, each only if MiniPaaS owns it for this
   * project and app. Objects already gone are fine. Idempotent.
   */
  deleteAppResources(namespace: string, projectId: string, applicationId: string): Promise<void>;
  /** Deletes the project namespace (and everything in it) only if MiniPaaS owns it for this project. */
  deleteProjectNamespace(namespace: string, projectId: string): Promise<void>;
}
