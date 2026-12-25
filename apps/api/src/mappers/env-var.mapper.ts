import type { EnvVarDto } from "@minipaas/contracts";
import type { StoredEnvVar } from "../types/env-var.types.js";

/** Secrets come back with `value: null`; their ciphertext never leaves the API either. */
export function toEnvVarDto(row: StoredEnvVar): EnvVarDto {
  return {
    name: row.name,
    secret: row.secret,
    value: row.secret ? null : row.value,
    updatedAt: row.updatedAt.toISOString(),
  };
}
