import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** How long an install link stays usable. */
export const INSTALL_STATE_TTL_MS = 15 * 60_000;

export interface InstallStateSigner {
  /** A `state` value bound to this user and an expiry, for the GitHub install link. */
  sign(userId: string, now?: Date): { state: string; expiresAt: Date };
  /** True only for an unexpired state this process signed for this user. */
  verify(state: string, userId: string, now?: Date): boolean;
}

/**
 * Stateless CSRF protection for the install flow: `<payload>.<hmac>`. The key lives only in
 * memory, so restarting the API invalidates open install links (the user starts again).
 */
export function createInstallStateSigner(key: Buffer = randomBytes(32)): InstallStateSigner {
  const mac = (payload: string) => createHmac("sha256", key).update(payload).digest();

  return {
    sign(userId, now = new Date()) {
      const expiresAt = new Date(now.getTime() + INSTALL_STATE_TTL_MS);
      const payload = Buffer.from(
        JSON.stringify({ u: userId, e: expiresAt.getTime(), n: randomBytes(8).toString("hex") }),
      ).toString("base64url");
      return { state: `${payload}.${mac(payload).toString("base64url")}`, expiresAt };
    },

    verify(state, userId, now = new Date()) {
      const [payload, signature, extra] = state.split(".");
      if (!payload || !signature || extra !== undefined) return false;
      const given = Buffer.from(signature, "base64url");
      const expected = mac(payload);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
      try {
        const { u, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
          u?: unknown;
          e?: unknown;
        };
        return u === userId && typeof e === "number" && e > now.getTime();
      } catch {
        return false;
      }
    },
  };
}
