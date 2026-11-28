export const DEFAULT_LOG_TAIL = 200;
export const MAX_LOG_TAIL = 1_000;
/** Per pod. Kubernetes stops reading at this many bytes. */
export const MAX_LOG_BYTES = 256 * 1024;
/** Longer lines are cut, so one huge line can't dominate the response. */
export const MAX_LOG_LINE_LENGTH = 4_096;
/** One replica in M1, plus a surge pod during a rollout, plus one spare. */
export const MAX_LOG_PODS = 3;
/** The app container name set by @minipaas/kubernetes builders. */
export const APP_CONTAINER_NAME = "app";
