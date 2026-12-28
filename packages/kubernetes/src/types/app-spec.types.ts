import type { ProjectQuota } from "./quota.types.js";

/**
 * Everything needed to render one application's Kubernetes objects.
 * Values come from the DB: IDs are UUIDs, `namespace` is the project's stored namespace name.
 */
export interface AppWorkloadSpec {
  projectId: string;
  applicationId: string;
  deploymentId: string;
  namespace: string;
  image: string;
  containerPort: number;
  hostname: string;
  cpuMillicores: number;
  memoryMiB: number;
  replicas: number;
  /** HTTP path for health probes. When unset, a TCP check on `containerPort` is used. */
  healthCheckPath?: string;
  /** Environment variables, already decrypted. Rendered into the app's Secret. */
  env?: Readonly<Record<string, string>>;
}

export interface BuildOptions {
  ingressClassName?: string;
  /** Namespace of the ingress controller pods allowed into project namespaces. */
  ingressNamespace?: string;
  /** Labels selecting the ingress controller pods in `ingressNamespace`. */
  ingressPodLabels?: Record<string, string>;
  /** Project namespace quota; `DEFAULT_PROJECT_QUOTA` when unset. */
  quota?: ProjectQuota;
}
