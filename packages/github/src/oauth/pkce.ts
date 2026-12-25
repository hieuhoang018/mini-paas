import { createHash, randomBytes } from "node:crypto";

export interface PkcePair {
  /** Kept server-side (in the signed sign-in cookie) and sent with the code exchange. */
  verifier: string;
  /** S256 of the verifier, sent in the authorize URL. */
  challenge: string;
}

/** RFC 7636 PKCE with S256: a 43-character verifier from 32 random bytes. */
export function createPkcePair(): PkcePair {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: pkceChallenge(verifier) };
}

export const pkceChallenge = (verifier: string): string =>
  createHash("sha256").update(verifier).digest("base64url");
