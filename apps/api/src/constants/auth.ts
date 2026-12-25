const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Session cookie (ADR 0002). Holds a random token; only its SHA-256 is stored. */
export const SESSION_COOKIE = "mp_session";
/** Short-lived sign-in cookie: signed `state` + PKCE verifier between start and callback. */
export const SIGN_IN_COOKIE = "mp_oauth";

export const SESSION_IDLE_MS = 7 * DAY_MS;
export const SESSION_ABSOLUTE_MS = 30 * DAY_MS;
/** `last_seen_at` is written at most this often per session. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * MINUTE_MS;
/** How often expired session rows are deleted (lookups also delete them lazily). */
export const SESSION_SWEEP_INTERVAL_MS = 60 * MINUTE_MS;

export const SIGN_IN_TTL_MS = 10 * MINUTE_MS;
export const INVITE_TTL_MS = 7 * DAY_MS;

/** Sign-in start + callback requests per client address per window. */
export const SIGN_IN_RATE_LIMIT = 20;
export const SIGN_IN_RATE_WINDOW_MS = 10 * MINUTE_MS;
