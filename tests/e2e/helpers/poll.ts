import { setTimeout as delay } from "node:timers/promises";

interface PollOptions {
  timeoutMs: number;
  intervalMs?: number;
  /** Shown in the timeout error, e.g. "deployment to finish". */
  waitingFor: string;
}

/** Calls `fn` until `done(value)` is true; throws with the last value on timeout. */
export async function pollUntil<T>(
  fn: () => Promise<T>,
  done: (value: T) => boolean,
  { timeoutMs, intervalMs = 1_000, waitingFor }: PollOptions,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      last = await fn();
      if (done(last)) return last;
    } catch (err) {
      lastError = err;
    }
    await delay(intervalMs);
  }
  const detail = last !== undefined ? JSON.stringify(last) : String(lastError);
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${waitingFor}. Last: ${detail}`);
}
