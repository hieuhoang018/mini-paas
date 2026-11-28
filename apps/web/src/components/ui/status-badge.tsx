import type { StatusView } from "@/lib/format/status";

/** A status word with its colour; the colour is never the only cue. */
export function StatusBadge({ label, tone }: StatusView) {
  return (
    <span className="badge" data-tone={tone}>
      <span className="badge-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
