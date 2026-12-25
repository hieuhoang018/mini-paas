import { NAMESPACE_PREFIX, SHORT_ID_LENGTH, WORKLOAD_PREFIX } from "../constants/defaults.js";
import { shortId } from "./ids.js";

/**
 * Namespace name for a project. Call once when the project is created and store it.
 * Builders read the stored value rather than re-deriving it.
 */
export function projectNamespaceName(projectId: string): string {
  return `${NAMESPACE_PREFIX}${shortId(projectId, SHORT_ID_LENGTH)}`;
}

/** Name shared by an application's Deployment, Service, and Ingress. */
export function workloadName(applicationId: string): string {
  return `${WORKLOAD_PREFIX}${shortId(applicationId, SHORT_ID_LENGTH)}`;
}

/** The Secret holding an application's environment variables. */
export function envSecretName(applicationId: string): string {
  return `${workloadName(applicationId)}-env`;
}
