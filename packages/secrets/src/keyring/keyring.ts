import { KEY_BYTES, KEY_ID_PATTERN } from "../constants/format.js";
import { SecretsConfigError } from "../errors/secrets-config.error.js";

export interface Keyring {
  /** Encrypts new values. */
  readonly current: { id: string; key: Buffer };
  /** Every key that may decrypt, by id (includes the current one). */
  find(id: string): Buffer | undefined;
  readonly ids: readonly string[];
}

const STRICT_BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Parses `<id>:<base64 32 bytes>[,<id>:<base64 32 bytes>...]`. The first key encrypts;
 * all of them decrypt. `variable` is only used in error messages.
 */
export function parseKeyring(raw: string, variable = "ENV_ENCRYPTION_KEYS"): Keyring {
  const entries = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) throw new SecretsConfigError(`${variable} has no keys`);

  const keys = new Map<string, Buffer>();
  entries.forEach((entry, index) => {
    const position = `${variable} entry ${index + 1}`;
    const separator = entry.indexOf(":");
    if (separator < 0) throw new SecretsConfigError(`${position} must look like <id>:<base64 key>`);
    const id = entry.slice(0, separator);
    const encoded = entry.slice(separator + 1);
    if (!KEY_ID_PATTERN.test(id)) {
      throw new SecretsConfigError(`${position}: the id may use letters, digits, - and _ (max 32)`);
    }
    if (keys.has(id)) throw new SecretsConfigError(`${position}: id "${id}" is used twice`);
    const key = STRICT_BASE64.test(encoded) ? Buffer.from(encoded, "base64") : Buffer.alloc(0);
    if (key.length !== KEY_BYTES) {
      throw new SecretsConfigError(
        `${position}: the key must be ${KEY_BYTES} bytes in base64 (openssl rand -base64 32)`,
      );
    }
    keys.set(id, key);
  });

  const [firstId, firstKey] = [...keys.entries()][0]!;
  return {
    current: { id: firstId, key: firstKey },
    find: (id) => keys.get(id),
    ids: [...keys.keys()],
  };
}
