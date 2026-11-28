/** Node network error codes (e.g. ECONNREFUSED) found on an error or its `cause` chain. */
export function networkErrorCode(err: unknown, depth = 0): string | undefined {
  if (depth > 4 || typeof err !== "object" || err === null) return undefined;
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && /^E[A-Z_]+$/.test(code)) return code;
  return networkErrorCode((err as { cause?: unknown }).cause, depth + 1);
}

/** HTTP status from a Kubernetes ApiException-like error, if present. */
export function httpStatusCode(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === "number" && code >= 100 && code < 600 ? code : undefined;
}
