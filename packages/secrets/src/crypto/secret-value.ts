import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ALGORITHM, FORMAT_VERSION, IV_BYTES, TAG_BYTES } from "../constants/format.js";
import { DecryptError } from "../errors/decrypt.error.js";
import type { Keyring } from "../keyring/keyring.js";

/**
 * Binds a ciphertext to where it belongs (e.g. `<application id>/<name>`). Decrypting with a
 * different context fails, so a value copied to another app or variable is refused.
 */
export type SecretContext = string;

const toBase64Url = (b: Buffer) => b.toString("base64url");

/** Encrypts with the keyring's current key: `v1:<key id>:<iv>:<ciphertext+tag>`. */
export function encryptSecret(keyring: Keyring, context: SecretContext, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyring.current.key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return [FORMAT_VERSION, keyring.current.id, toBase64Url(iv), toBase64Url(body)].join(":");
}

/** The key id a stored value was encrypted with, or null if it isn't a stored value. */
export function secretKeyId(stored: string): string | null {
  const parts = stored.split(":");
  return parts.length === 4 && parts[0] === FORMAT_VERSION ? parts[1]! : null;
}

export function decryptSecret(keyring: Keyring, context: SecretContext, stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) throw new DecryptError("MALFORMED");
  const [, keyId, ivText, bodyText] = parts as [string, string, string, string];
  const key = keyring.find(keyId);
  if (!key) throw new DecryptError("UNKNOWN_KEY", keyId);
  const iv = Buffer.from(ivText, "base64url");
  const body = Buffer.from(bodyText, "base64url");
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) throw new DecryptError("MALFORMED");

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(body.subarray(body.length - TAG_BYTES));
  try {
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new DecryptError("TAMPERED", keyId);
  }
}

/**
 * Size of the plaintext in bytes, read from the ciphertext without decrypting (GCM doesn't
 * pad). Null when the value isn't in the stored format. Lets size limits count kept secrets.
 */
export function secretPlaintextBytes(stored: string): number | null {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) return null;
  const body = Buffer.from(parts[3]!, "base64url").length - TAG_BYTES;
  return body >= 0 ? body : null;
}

/** Decrypts with any known key and encrypts again with the current one. */
export function reencryptSecret(keyring: Keyring, context: SecretContext, stored: string): string {
  return encryptSecret(keyring, context, decryptSecret(keyring, context, stored));
}
