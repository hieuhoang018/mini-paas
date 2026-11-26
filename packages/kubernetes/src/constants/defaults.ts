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
