import { envSecretContext, type EnvVarSnapshot } from "@minipaas/db";
import { reencryptSecret, secretKeyId, type Keyring } from "@minipaas/secrets";

export interface ReencryptTarget {
  applicationId: string;
  name: string;
  encryptedValue: string;
}

/** True when the value isn't encrypted with the keyring's current key. */
export const needsReencrypt = (keyring: Keyring, encryptedValue: string): boolean =>
  secretKeyId(encryptedValue) !== keyring.current.id;

/** Re-encrypts one stored secret with the current key (throws DecryptError if it can't). */
export const reencryptValue = (keyring: Keyring, target: ReencryptTarget): string =>
  reencryptSecret(
    keyring,
    envSecretContext(target.applicationId, target.name),
    target.encryptedValue,
  );

/** A deployment snapshot with every secret on the current key; `changed` false if none moved. */
export function reencryptSnapshot(
  keyring: Keyring,
  applicationId: string,
  snapshot: readonly EnvVarSnapshot[],
): { snapshot: EnvVarSnapshot[]; changed: boolean } {
  let changed = false;
  const next = snapshot.map((variable) => {
    if (!("encryptedValue" in variable) || !needsReencrypt(keyring, variable.encryptedValue)) {
      return variable;
    }
    changed = true;
    return {
      name: variable.name,
      encryptedValue: reencryptValue(keyring, { applicationId, ...variable }),
    };
  });
  return { snapshot: next, changed };
}
