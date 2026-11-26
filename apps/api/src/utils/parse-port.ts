/** Parses a TCP port from an env value, falling back to `fallback` when unset. */
export function parsePort(value: string | undefined, fallback: number, name = "port"): number {
  if (value === undefined || value === "") return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535, got "${value}"`);
  }
  return port;
}
