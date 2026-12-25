export const DEFAULT_INGRESS_CLASS = "traefik";
export const CONTAINER_NAME = "app";
export const PORT_NAME = "http";
export const SERVICE_PORT = 80;

/** Fail a rollout that hasn't progressed in this long. */
export const PROGRESS_DEADLINE_SECONDS = 120;
export const REVISION_HISTORY_LIMIT = 5;

export const NAMESPACE_PREFIX = "mp-";
export const WORKLOAD_PREFIX = "app-";
/** Hex chars of the ID kept in generated names. Uniqueness is enforced by the DB. */
export const SHORT_ID_LENGTH = 12;

/** Pod Security Admission levels applied to project namespaces. */
export const POD_SECURITY_ENFORCE = "baseline";
export const POD_SECURITY_WARN = "restricted";
export const POD_SECURITY_AUDIT = "restricted";

/**
 * Linux capabilities app containers keep after dropping ALL. NET_BIND_SERVICE lets apps listen
 * on ports below 1024; CHOWN, SETUID, and SETGID let root images such as nginx:alpine switch to
 * their unprivileged worker user at startup (they crash without them).
 */
export const ADDED_CAPABILITIES = ["NET_BIND_SERVICE", "CHOWN", "SETUID", "SETGID"] as const;

/** Name of the per-project NetworkPolicy. */
export const NETWORK_POLICY_NAME = "minipaas-ingress";
/** Where the ingress controller runs (K3s default: Traefik in kube-system). */
export const DEFAULT_INGRESS_NAMESPACE = "kube-system";
export const DEFAULT_INGRESS_POD_LABELS: Readonly<Record<string, string>> = {
  "app.kubernetes.io/name": "traefik",
};
