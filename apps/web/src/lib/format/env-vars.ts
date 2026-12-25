import type { EnvVarDto, EnvVarInput, ValidationIssueDto } from "@minipaas/contracts";

/** One row in the editor. `value` is the plain value, or a new value for a secret. */
export interface EnvRow {
  name: string;
  secret: boolean;
  value: string;
  /** A stored secret left as it is (its value is never sent to the browser). */
  keep: boolean;
}

// Same rules as the API (packages/kubernetes ENV_*); the API stays the authority.
const NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
const RESERVED = ["KUBERNETES_", "MINIPAAS_"];
export const MAX_VARIABLES = 50;
const MAX_NAME_LENGTH = 128;

export const rowsFrom = (variables: EnvVarDto[]): EnvRow[] =>
  variables.map((v) => ({
    name: v.name,
    secret: v.secret,
    value: v.secret ? "" : (v.value ?? ""),
    keep: v.secret,
  }));

/** What's wrong with a new variable's name, or null. */
export function newNameProblem(name: string, taken: readonly string[]): string | null {
  if (!name) return "Enter a name.";
  if (name.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
  if (!NAME_PATTERN.test(name)) {
    return "Use A–Z, 0–9, and _, and don't start with a digit.";
  }
  const reserved = RESERVED.find((prefix) => name.startsWith(prefix));
  if (reserved) return `Names starting with ${reserved} are reserved.`;
  if (taken.includes(name)) return `${name} already exists.`;
  return null;
}

export const toEnvInput = (rows: readonly EnvRow[]): EnvVarInput[] =>
  rows.map((row) =>
    row.secret && row.keep
      ? { name: row.name, secret: true, keep: true }
      : { name: row.name, secret: row.secret, value: row.value },
  ) as EnvVarInput[];

/** True when saving would change something. */
export function envChanged(saved: EnvVarDto[], rows: readonly EnvRow[]): boolean {
  if (saved.length !== rows.length) return true;
  return rows.some((row, i) => {
    const before = saved[i]!;
    if (row.name !== before.name || row.secret !== before.secret) return true;
    return row.secret ? !row.keep : row.value !== before.value;
  });
}

/**
 * API issues keyed by row name: paths look like `variables.3.name` or `variables.3.value`.
 * Issues without a row (e.g. the total size) come back under `""`.
 */
export function issuesByRow(
  rows: readonly EnvRow[],
  issues: readonly ValidationIssueDto[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const match = /^variables\.(\d+)/.exec(issue.path);
    const row = match ? rows[Number(match[1])] : undefined;
    const key = row?.name ?? "";
    out[key] ??= issue.message;
  }
  return out;
}

/** "Changed environment variables: A, B" from the audit event's name lists. */
export function describeEnvChange(metadata: Record<string, unknown> | null): string {
  const names = ["added", "updated", "removed"]
    .flatMap((key) => {
      const value = metadata?.[key];
      return typeof value === "string" && value ? value.split(",") : [];
    })
    .sort();
  return names.length > 0
    ? `Changed environment variables: ${[...new Set(names)].join(", ")}`
    : "Changed environment variables";
}
