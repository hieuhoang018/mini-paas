import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashSessionToken, newSessionToken } from "../../src/utils/session-token.js";

describe("session tokens", () => {
  it("are 32 random bytes in base64url, stored as their SHA-256", () => {
    const { token, tokenHash } = newSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(tokenHash)).toEqual(createHash("sha256").update(token).digest());
    expect(newSessionToken().token).not.toBe(token);
  });

  it("aren't hashed (or looked up) when malformed", () => {
    for (const bad of [undefined, "", "short", "A".repeat(44), `${"A".repeat(42)}=`]) {
      expect(hashSessionToken(bad)).toBeNull();
    }
  });
});
