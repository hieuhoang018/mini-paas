import { createHash, randomBytes } from "node:crypto";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** A new session token (32 random bytes, base64url) and the SHA-256 that gets stored. */
export function newSessionToken(): { token: string; tokenHash: Uint8Array<ArrayBuffer> } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSessionToken(token)! };
}

/** SHA-256 of a well-formed token; null for anything that can't be one (no DB lookup). */
export function hashSessionToken(token: string | undefined): Uint8Array<ArrayBuffer> | null {
  if (!token || !TOKEN.test(token)) return null;
  return new Uint8Array(createHash("sha256").update(token).digest());
}
