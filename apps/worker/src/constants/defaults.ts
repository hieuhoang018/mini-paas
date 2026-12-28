export const DEFAULT_KUBE_CONTEXT = "k3d-minipaas";
export const DEFAULT_POLL_INTERVAL_MS = 2_000;
export const DEFAULT_LEASE_MS = 30_000;
/** Longer than the Deployment's progressDeadlineSeconds (120s), so Kubernetes usually decides first. */
export const DEFAULT_ROLLOUT_TIMEOUT_MS = 180_000;

/** How often a rollout is observed (and the lease renewed) while waiting. */
export const ROLLOUT_POLL_INTERVAL_MS = 2_000;
/** How long a build waits before checking again while another deployment of its app runs. */
export const BUILD_BUSY_RETRY_MS = 5_000;
/** Pause after an unexpected loop error (e.g. DB unreachable) before trying again. */
export const LOOP_ERROR_BACKOFF_MS = 5_000;

/** Retry backoff: BASE * 2^(attempt-1), capped at MAX. */
export const RETRY_BASE_DELAY_MS = 5_000;
export const RETRY_MAX_DELAY_MS = 300_000;

/** How often the worker writes its heartbeat and checks the cluster. */
export const HEARTBEAT_INTERVAL_MS = 10_000;
/** Not ready (and shown offline) when the last good heartbeat is older than this. */
export const HEARTBEAT_STALE_MS = 30_000;
/** Heartbeat rows of workers unseen for this long are deleted. */
export const HEARTBEAT_RETENTION_MS = 24 * 60 * 60 * 1000;
/** Cap on one cluster check, so a hung API server can't stall the heartbeat. */
export const CLUSTER_PING_TIMEOUT_MS = 5_000;
/** Health endpoints, on loopback by default. */
export const DEFAULT_HEALTH_HOST = "127.0.0.1";
export const DEFAULT_HEALTH_PORT = 3002;

/** Server-side apply field manager: marks which fields MiniPaaS owns on each object. */
export const FIELD_MANAGER = "minipaas-worker";
