import { ENV_LIMITS, ENV_NAME_PATTERN, RESERVED_ENV_PREFIXES } from "../constants/env.js";

/** Why a variable name is refused, or null when it's fine. */
export function envNameProblem(name: string): string | null {
  if (name.length === 0 || name.length > ENV_LIMITS.maxNameLength) {
    return `must be 1 to ${ENV_LIMITS.maxNameLength} characters`;
  }
  if (!ENV_NAME_PATTERN.test(name)) {
    return "may use A-Z, 0-9, and _, and must not start with a digit";
  }
  const reserved = RESERVED_ENV_PREFIXES.find((prefix) => name.startsWith(prefix));
  return reserved ? `must not start with ${reserved} (reserved)` : null;
}

export const utf8Bytes = (value: string): number => Buffer.byteLength(value, "utf8");
