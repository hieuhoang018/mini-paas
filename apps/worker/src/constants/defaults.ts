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

/** Server-side apply field manager: marks which fields MiniPaaS owns on each object. */
export const FIELD_MANAGER = "minipaas-worker";
