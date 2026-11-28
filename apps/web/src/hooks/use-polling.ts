"use client";

import { useEffect, useRef } from "react";

export interface PollingOptions {
  enabled?: boolean;
  /** Run the first tick right away instead of after one interval. */
  immediate?: boolean;
}

/**
 * Calls `tick` every `intervalMs` without overlapping calls. Skips ticks while the tab is
 * hidden and aborts the in-flight call on unmount or when disabled.
 */
export function usePolling(
  tick: (signal: AbortSignal) => Promise<void>,
  intervalMs: number,
  { enabled = true, immediate = false }: PollingOptions = {},
): void {
  const tickRef = useRef(tick);
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      if (document.visibilityState === "visible") {
        try {
          await tickRef.current(controller.signal);
        } catch {
          // Ticks report their own errors; keep polling.
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(run, intervalMs);
    };
    timer = setTimeout(run, immediate ? 0 : intervalMs);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [intervalMs, enabled, immediate]);
}
