/** Slugs become hostname labels, so keep them short enough to leave room for the domain. */
export const MAX_SLUG_LENGTH = 40;

/** App slugs that would shadow platform hostnames if used as `<slug>.<domain>`. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "api",
  "www",
  "admin",
  "dashboard",
  "minipaas",
]);
