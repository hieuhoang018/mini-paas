export interface RateLimiter {
  /** Counts one attempt for `key`; false once the key is over the limit in this window. */
  attempt(key: string): boolean;
}

/**
 * Fixed-window counter per key, in memory (one API instance; no Redis, ADR 0002). Old
 * windows are dropped as new ones start, so memory stays bounded by active clients.
 */
export function createRateLimiter(
  limit: number,
  windowMs: number,
  now: () => number = Date.now,
): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = now();

  return {
    attempt(key) {
      const time = now();
      if (time - lastSweep >= windowMs) {
        for (const [k, w] of windows) if (time - w.start >= windowMs) windows.delete(k);
        lastSweep = time;
      }
      const current = windows.get(key);
      if (!current || time - current.start >= windowMs) {
        windows.set(key, { start: time, count: 1 });
        return true;
      }
      current.count += 1;
      return current.count <= limit;
    },
  };
}
