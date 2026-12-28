const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
];

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "3 minutes ago", "yesterday". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 10) return "just now";
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === "second") {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
}

/** "4.2s", "1m 05s". */
export function duration(fromIso: string, toIso: string): string {
  return formatDurationMs(new Date(toIso).getTime() - new Date(fromIso).getTime());
}

/** "4.2s", "34s", "1m 05s". */
export function formatDurationMs(value: number): string {
  const ms = Math.max(0, value);
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

/** "14:18:02 UTC" */
export function clockUtc(iso: string): string {
  return `${new Date(iso).toISOString().slice(11, 19)} UTC`;
}

/** Full timestamp for tooltips, in the viewer's locale. */
export function fullTime(iso: string): string {
  return new Date(iso).toLocaleString();
}
