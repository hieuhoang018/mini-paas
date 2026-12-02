import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "sha256=";

/** The `X-Hub-Signature-256` value GitHub would send for this body. Also used by tests. */
export function signWebhookPayload(secret: string, rawBody: string | Buffer): string {
  return PREFIX + createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * Checks `X-Hub-Signature-256` against the exact bytes received (constant-time). Rejects a
 * missing header, another algorithm, malformed hex, and an empty secret.
 */
export function verifyWebhookSignature(
  secret: string,
  rawBody: string | Buffer,
  header: string | undefined,
): boolean {
  if (!secret || !header?.startsWith(PREFIX)) return false;
  const received = header.slice(PREFIX.length);
  if (!/^[a-f0-9]{64}$/.test(received)) return false;
  const expected = signWebhookPayload(secret, rawBody).slice(PREFIX.length);
  return timingSafeEqual(Buffer.from(received, "hex"), Buffer.from(expected, "hex"));
}
