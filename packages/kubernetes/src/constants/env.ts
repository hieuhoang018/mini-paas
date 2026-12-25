/** Environment variable rules (ADR 0003). The API validates with the same values. */
export const ENV_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;
/** Names the platform or Kubernetes may set; apps can't override them. */
export const RESERVED_ENV_PREFIXES = ["KUBERNETES_", "MINIPAAS_"] as const;
export const ENV_LIMITS = {
  maxVariables: 50,
  maxNameLength: 128,
  /** UTF-8 bytes per value. */
  maxValueBytes: 8 * 1024,
  /** UTF-8 bytes of all values together. */
  maxTotalBytes: 64 * 1024,
} as const;
