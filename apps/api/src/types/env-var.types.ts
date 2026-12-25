import type { AppEnvVar } from "@minipaas/db";

export type StoredEnvVar = Pick<
  AppEnvVar,
  "name" | "secret" | "value" | "encryptedValue" | "updatedAt"
>;

/** A row to write: exactly one of `value` (plain) and `encryptedValue` (secret) is set. */
export type EnvVarWrite = Pick<AppEnvVar, "name" | "secret" | "value" | "encryptedValue">;

/** What replacing an app's variables changes; names only in `audit`. */
export interface EnvChangePlan {
  upsert: EnvVarWrite[];
  remove: string[];
  audit: { added: string[]; updated: string[]; removed: string[] };
}
