/**
 * One variable in `deployments.env_vars` (ADR 0003). The API writes the snapshot when it
 * queues a deployment; the worker reads it. Secrets stay encrypted in the snapshot.
 */
export type EnvVarSnapshot =
  { name: string; value: string } | { name: string; encryptedValue: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Validates the stored JSON. Throws (naming no values) if a row has an unexpected shape. */
export function parseEnvSnapshot(json: unknown): EnvVarSnapshot[] {
  if (!Array.isArray(json)) throw new Error("env_vars must be an array");
  return json.map((item, index) => {
    if (!isRecord(item) || typeof item.name !== "string") {
      throw new Error(`env_vars[${index}] has no name`);
    }
    if (typeof item.value === "string" && item.encryptedValue === undefined) {
      return { name: item.name, value: item.value };
    }
    if (typeof item.encryptedValue === "string" && item.value === undefined) {
      return { name: item.name, encryptedValue: item.encryptedValue };
    }
    throw new Error(
      `env_vars[${index}] (${item.name}) must have exactly one of value, encryptedValue`,
    );
  });
}

/** Context that binds a secret's ciphertext to its app and name. */
export const envSecretContext = (applicationId: string, name: string): string =>
  `${applicationId}/${name}`;
