import type { EnvVarInput } from "@minipaas/contracts";
import { ENV_LIMITS, utf8Bytes } from "@minipaas/kubernetes";
import { secretPlaintextBytes } from "@minipaas/secrets";
import { BadRequestError } from "../errors/bad-request.error.js";
import { ValidationError } from "../errors/validation.error.js";
import type { EnvChangePlan, StoredEnvVar } from "../types/env-var.types.js";

/** Encrypts a new secret value for one variable name. */
export type EncryptEnvValue = (name: string, value: string) => string;

/**
 * Works out what replacing the stored set with `items` changes. Pure apart from `encrypt`.
 * Unchanged plain values and kept secrets aren't rewritten, so `updatedAt` stays meaningful.
 */
export function planEnvChange(
  existing: readonly StoredEnvVar[],
  items: readonly EnvVarInput[],
  encrypt: EncryptEnvValue,
): EnvChangePlan {
  const stored = new Map(existing.map((v) => [v.name, v]));
  const plan: EnvChangePlan = {
    upsert: [],
    remove: [],
    audit: { added: [], updated: [], removed: [] },
  };
  let totalBytes = 0;

  for (const item of items) {
    const before = stored.get(item.name);
    if ("keep" in item) {
      if (!before?.secret || !before.encryptedValue) {
        throw new BadRequestError(
          "ENV_VAR_UNKNOWN",
          `${item.name} isn't a stored secret, so it can't be kept; give it a value`,
        );
      }
      totalBytes += secretPlaintextBytes(before.encryptedValue) ?? 0;
      continue;
    }

    totalBytes += utf8Bytes(item.value);
    if (!item.secret && before && !before.secret && before.value === item.value) continue;

    plan.upsert.push(
      item.secret
        ? {
            name: item.name,
            secret: true,
            value: null,
            encryptedValue: encrypt(item.name, item.value),
          }
        : { name: item.name, secret: false, value: item.value, encryptedValue: null },
    );
    (before ? plan.audit.updated : plan.audit.added).push(item.name);
  }

  if (totalBytes > ENV_LIMITS.maxTotalBytes) {
    throw new ValidationError([
      {
        path: "variables",
        message: `Values must total at most ${ENV_LIMITS.maxTotalBytes / 1024} KiB`,
      },
    ]);
  }

  const wanted = new Set(items.map((i) => i.name));
  plan.remove = existing.filter((v) => !wanted.has(v.name)).map((v) => v.name);
  plan.audit.removed = [...plan.remove];
  return plan;
}

export const planChangesNothing = (plan: EnvChangePlan): boolean =>
  plan.upsert.length === 0 && plan.remove.length === 0;
