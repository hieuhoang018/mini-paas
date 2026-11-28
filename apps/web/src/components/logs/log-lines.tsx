import { Fragment } from "react";
import styles from "./log-lines.module.css";

/** Highlights each match of `query` (case-insensitive) in a line. */
export function highlight(line: string, query: string) {
  const q = query.trim();
  if (!q) return line;
  const lower = line.toLowerCase();
  const needle = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(needle);
  while (at !== -1) {
    parts.push(line.slice(from, at));
    parts.push(<mark key={at}>{line.slice(at, at + needle.length)}</mark>);
    from = at + needle.length;
    at = lower.indexOf(needle, from);
  }
  parts.push(line.slice(from));
  return parts.map((p, i) => <Fragment key={i}>{p}</Fragment>);
}

/** Terminal-style log output with line numbers. */
export function LogLines({
  lines,
  query = "",
  empty,
  ref,
}: {
  lines: string[];
  query?: string;
  empty: string;
  ref?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className={styles.terminal} ref={ref} tabIndex={0} aria-label="Log output">
      {lines.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ol className={styles.lines}>
          {lines.map((line, i) => (
            <li key={i}>
              <span className={styles.num} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.text}>{highlight(line, query)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
