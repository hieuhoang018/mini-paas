/** Window of the admin overview's deployment counts, chart, and median. */
export const OVERVIEW_DAYS = 14;
/** Rows in the overview's recent jobs and recent failures. */
export const OVERVIEW_RECENT_LIMIT = 10;
/** Workers unseen for longer are offline (the worker beats every 10s; same as its readiness). */
export const WORKER_ONLINE_MS = 30_000;
/** Workers unseen for longer aren't listed. */
export const WORKER_LISTED_MS = 24 * 60 * 60 * 1000;
