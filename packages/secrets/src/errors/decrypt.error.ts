export type DecryptFailure = "MALFORMED" | "UNKNOWN_KEY" | "TAMPERED";

/**
 * A stored value can't be decrypted. Carries only the reason and the key id from the stored
 * value, never key material or plaintext.
 */
export class DecryptError extends Error {
  override readonly name = "DecryptError";

  constructor(
    readonly reason: DecryptFailure,
    readonly keyId?: string,
  ) {
    super(
      reason === "UNKNOWN_KEY"
        ? `No configured key has id "${keyId}"`
        : reason === "MALFORMED"
          ? "Stored value is not in the expected format"
          : "Stored value failed authentication (wrong key, wrong owner, or modified)",
    );
  }
}
