import { envSecretContext, type EnvVarSnapshot } from "@minipaas/db";
import { decryptSecret, DecryptError, type Keyring } from "@minipaas/secrets";
import { SecretsUnavailableError } from "../errors/secrets-unavailable.error.js";

/**
 * Turns a deployment's variable snapshot into plain values for the app's Secret. Secrets are
 * decrypted here, in memory, just before rendering; nothing decrypted is stored or logged.
 */
export function resolveEnv(
  applicationId: string,
  snapshot: readonly EnvVarSnapshot[],
  keyring: Keyring | null,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const variable of snapshot) {
    if ("value" in variable) {
      env[variable.name] = variable.value;
      continue;
    }
    if (!keyring) throw new SecretsUnavailableError(variable.name, "NOT_CONFIGURED");
    try {
      env[variable.name] = decryptSecret(
        keyring,
        envSecretContext(applicationId, variable.name),
        variable.encryptedValue,
      );
    } catch (err) {
      if (err instanceof DecryptError) throw new SecretsUnavailableError(variable.name, err.reason);
      throw err;
    }
  }
  return env;
}
