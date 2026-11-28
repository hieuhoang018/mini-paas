/**
 * Short display id: `dep_` + the last 6 hex digits. UUIDv7 ids start with a timestamp, so the
 * end (random bits) is what tells deployments apart.
 */
export function shortDeploymentId(id: string): string {
  return `dep_${id.replace(/-/g, "").slice(-6)}`;
}
