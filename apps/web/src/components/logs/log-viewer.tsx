"use client";

import type { AppLogsDto } from "@minipaas/contracts";
import { Copy, Download, Eraser, Pause, Play, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { isApiError } from "@/lib/api/api-error";
import { getLogs } from "@/lib/api/observability";
import { ErrorNotice } from "../ui/error-notice";
import { useToast } from "../ui/toast";
import { LogLines } from "./log-lines";
import styles from "./log-viewer.module.css";

const TAILS = [100, 200, 500, 1000] as const;
const FOLLOW_MS = 3000;

/** Recent container output. Follow re-reads the last N lines every few seconds. */
export function LogViewer({ applicationId, slug }: { applicationId: string; slug: string }) {
  const toast = useToast();
  const [logs, setLogs] = useState<AppLogsDto | null>(null);
  const [podName, setPodName] = useState<string | null>(null);
  const [tail, setTail] = useState<number>(200);
  const [previous, setPrevious] = useState(false);
  const [following, setFollowing] = useState(true);
  const [query, setQuery] = useState("");
  // Lines before this count are hidden ("Clear" is a view action; logs stay on the cluster).
  const [clearedAt, setClearedAt] = useState<{ pod: string; count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const terminal = useRef<HTMLDivElement>(null);

  const fetchLogs = useCallback(
    async (options: { tail: number; previous: boolean }, signal: AbortSignal) => {
      try {
        setLogs(await getLogs(applicationId, options, signal));
        setError(null);
      } catch (err) {
        if (signal.aborted) return;
        setError(isApiError(err) ? err.message : "Couldn't load logs.");
      }
    },
    [applicationId],
  );
  const poll = useCallback(
    (signal: AbortSignal) => fetchLogs({ tail, previous }, signal),
    [fetchLogs, tail, previous],
  );
  usePolling(poll, FOLLOW_MS, { enabled: following, immediate: true });

  /** Option changes load right away, followed or paused. */
  function change(next: { tail?: number; previous?: boolean }) {
    const options = { tail: next.tail ?? tail, previous: next.previous ?? previous };
    setTail(options.tail);
    setPrevious(options.previous);
    void fetchLogs(options, new AbortController().signal);
  }

  const pods = logs?.pods ?? [];
  const pod = pods.find((p) => p.pod === podName) ?? pods[0];
  const all = pod?.lines ?? [];
  const lines = clearedAt && pod && clearedAt.pod === pod.pod ? all.slice(clearedAt.count) : all;
  const shown = query.trim()
    ? lines.filter((l) => l.toLowerCase().includes(query.trim().toLowerCase()))
    : lines;

  // Keep the newest line in view while following.
  useEffect(() => {
    const el = terminal.current;
    if (following && el) el.scrollTop = el.scrollHeight;
  }, [following, shown.length]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown.join("\n"));
      toast.ok("Logs copied", `${shown.length} lines`);
    } catch {
      toast.failed("Couldn't copy the logs");
    }
  }

  function download() {
    const blob = new Blob([shown.join("\n") + "\n"], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-${pod?.pod ?? "logs"}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack">
      <div className={styles.toolbar}>
        <label className="field" style={{ gap: 4 }}>
          <span className="label">Pod</span>
          <select
            className="select mono"
            value={pod?.pod ?? ""}
            onChange={(e) => setPodName(e.target.value)}
            disabled={pods.length === 0}
          >
            {pods.length === 0 && <option value="">No pods</option>}
            {pods.map((p) => (
              <option key={p.pod} value={p.pod}>
                {p.pod}
                {p.ready ? "" : " (not ready)"}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ gap: 4 }}>
          <span className="label">Lines</span>
          <select
            className="select"
            value={tail}
            onChange={(e) => change({ tail: Number(e.target.value) })}
          >
            {TAILS.map((t) => (
              <option key={t} value={t}>
                Last {t}
              </option>
            ))}
          </select>
        </label>
        <label className="check small" style={{ alignSelf: "end", height: 34 }}>
          <input
            type="checkbox"
            checked={previous}
            onChange={(e) => change({ previous: e.target.checked })}
          />
          Previous container
        </label>
        <label className={styles.search}>
          <Search size={14} aria-hidden="true" />
          <span className="sr-only">Search logs</span>
          <input
            type="search"
            className="input"
            placeholder="Search logs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <p className="small muted" style={{ margin: 0 }} role="status">
          <span
            className="dot"
            data-tone={following ? "ok" : "neutral"}
            style={{ display: "inline-block", marginRight: 6 }}
          />
          {following ? "Following: refreshes every 3s" : "Paused"}
          {pod && ` · ${pod.restartCount} ${pod.restartCount === 1 ? "restart" : "restarts"}`}
          {pod?.truncated && " · some output was cut"}
        </p>
        <div className="row">
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={() => setFollowing((f) => !f)}
          >
            {following ? (
              <Pause size={12} aria-hidden="true" />
            ) : (
              <Play size={12} aria-hidden="true" />
            )}
            {following ? "Pause" : "Follow"}
          </button>
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={copy}
            disabled={shown.length === 0}
          >
            <Copy size={12} aria-hidden="true" /> Copy
          </button>
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={download}
            disabled={shown.length === 0}
          >
            <Download size={12} aria-hidden="true" /> Download
          </button>
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={() => pod && setClearedAt({ pod: pod.pod, count: all.length })}
            disabled={lines.length === 0}
            title="Hide the lines shown so far"
          >
            <Eraser size={12} aria-hidden="true" /> Clear
          </button>
        </div>
      </div>

      <ErrorNotice message={error} />
      <LogLines
        ref={terminal}
        lines={shown}
        query={query}
        empty={
          logs === null
            ? "Loading logs…"
            : pods.length === 0
              ? "No pods are running for this app, so there are no logs to show."
              : query.trim() && lines.length > 0
                ? `No lines match “${query.trim()}”.`
                : previous
                  ? "No previous container. It hasn't restarted."
                  : "No output yet."
        }
      />
      <p className="hint">
        Shows the last {tail} lines per pod (up to 3 pods). Logs aren&apos;t stored by MiniPaaS.
      </p>
    </div>
  );
}
