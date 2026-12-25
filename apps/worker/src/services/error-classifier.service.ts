import { InvalidAppSpecError } from "@minipaas/kubernetes";
import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import { KubernetesApplyError } from "../errors/kubernetes-apply.error.js";
import { OwnershipConflictError } from "../errors/ownership-conflict.error.js";
import { SecretsUnavailableError } from "../errors/secrets-unavailable.error.js";
import type { DeploymentFailure } from "../types/failure.types.js";
import { httpStatusCode, networkErrorCode } from "@minipaas/kubernetes/client";

/** HTTP statuses from the Kubernetes API worth retrying (overload, conflicts, outages). */
const RETRYABLE_STATUSES = new Set([404, 408, 409, 429]);

/** Maps any error thrown while deploying to a stable code, a safe message, and a retry decision. */
export function classifyError(err: unknown): DeploymentFailure {
  if (err instanceof InvalidAppSpecError) {
    return {
      code: "INVALID_SPEC",
      safeMessage: `${FAILURE_MESSAGES.invalidSpec}: ${err.message}`,
      retryable: false,
    };
  }
  // Trying again won't make a missing key appear or a modified value valid.
  if (err instanceof SecretsUnavailableError) {
    return {
      code: "SECRETS_UNAVAILABLE",
      safeMessage: FAILURE_MESSAGES.secretsUnavailable,
      retryable: false,
    };
  }
  if (err instanceof OwnershipConflictError) {
    return {
      code: "INTERNAL_ERROR",
      safeMessage: FAILURE_MESSAGES.ownershipConflict,
      retryable: false,
    };
  }

  const kind = err instanceof KubernetesApplyError ? err.kind : undefined;
  const inner = err instanceof KubernetesApplyError ? err.cause : err;

  const status = httpStatusCode(inner);
  if (status !== undefined) return classifyHttpStatus(status, kind);

  if (networkErrorCode(inner)) {
    return {
      code: "K8S_UNAVAILABLE",
      safeMessage: FAILURE_MESSAGES.clusterUnavailable,
      retryable: true,
    };
  }

  // Unknown (e.g. a transient DB error): retry, bounded by the job's maxAttempts.
  return { code: "INTERNAL_ERROR", safeMessage: FAILURE_MESSAGES.unexpected, retryable: true };
}

function classifyHttpStatus(status: number, kind: string | undefined): DeploymentFailure {
  if (status === 401 || status === 403) {
    return { code: "K8S_UNAVAILABLE", safeMessage: FAILURE_MESSAGES.forbidden, retryable: false };
  }
  if (status === 400 || status === 422) {
    return kind === "Ingress"
      ? { code: "INGRESS_FAILURE", safeMessage: FAILURE_MESSAGES.ingressRejected, retryable: false }
      : { code: "INVALID_SPEC", safeMessage: FAILURE_MESSAGES.clusterRejected, retryable: false };
  }
  if (status >= 500 || RETRYABLE_STATUSES.has(status)) {
    return {
      code: "K8S_UNAVAILABLE",
      safeMessage: FAILURE_MESSAGES.clusterUnavailable,
      retryable: true,
    };
  }
  return { code: "INTERNAL_ERROR", safeMessage: FAILURE_MESSAGES.unexpected, retryable: false };
}
