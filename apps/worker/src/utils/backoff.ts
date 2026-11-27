import { RETRY_BASE_DELAY_MS, RETRY_MAX_DELAY_MS } from "../constants/defaults.js";

/** Exponential backoff for the given attempt (1-based): 5s, 10s, 20s, ... capped at 5 min. */
export function retryDelayMs(
  attempt: number,
  base = RETRY_BASE_DELAY_MS,
  max = RETRY_MAX_DELAY_MS,
): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(max, base * 2 ** exponent);
}
