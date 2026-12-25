import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface SignedValueCodec<T> {
  /** `<payload>.<hmac>`, base64url, valid until `expiresAt`. */
  encode(value: T, expiresAt: Date): string;
  /** The value, or null when tampered with, malformed, or expired. */
  decode(signed: string | undefined, now?: Date): T | null;
}

/**
 * HMAC-signed, expiring JSON for short-lived cookies. The key lives in memory, so a restart
 * invalidates outstanding values (the user just starts again).
 */
export function createSignedValueCodec<T>(
  isValue: (value: unknown) => value is T,
  key: Buffer = randomBytes(32),
): SignedValueCodec<T> {
  const mac = (payload: string) => createHmac("sha256", key).update(payload).digest();

  return {
    encode(value, expiresAt) {
      const payload = Buffer.from(JSON.stringify({ v: value, e: expiresAt.getTime() })).toString(
        "base64url",
      );
      return `${payload}.${mac(payload).toString("base64url")}`;
    },

    decode(signed, now = new Date()) {
      const [payload, signature, extra] = signed?.split(".") ?? [];
      if (!payload || !signature || extra !== undefined) return null;
      const given = Buffer.from(signature, "base64url");
      const expected = mac(payload);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      try {
        const { v, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
          v?: unknown;
          e?: unknown;
        };
        return typeof e === "number" && e > now.getTime() && isValue(v) ? v : null;
      } catch {
        return null;
      }
    },
  };
}
