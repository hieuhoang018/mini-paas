import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  reencryptSecret,
  secretKeyId,
  secretPlaintextBytes,
} from "../../src/crypto/secret-value.js";
import { DecryptError } from "../../src/errors/decrypt.error.js";
import { parseKeyring } from "../../src/keyring/keyring.js";

const key = () => randomBytes(32).toString("base64");
const ring = parseKeyring(`k1:${key()}`);
const CONTEXT = "app-1/DATABASE_URL";

function failure(fn: () => unknown): DecryptError {
  try {
    fn();
  } catch (err) {
    if (err instanceof DecryptError) return err;
    throw err;
  }
  throw new Error("expected a DecryptError");
}

describe("encryptSecret / decryptSecret", () => {
  it("round-trips, including unicode and empty values", () => {
    for (const value of ["postgres://u:p@h/db", "", "héllo ✓"]) {
      expect(decryptSecret(ring, CONTEXT, encryptSecret(ring, CONTEXT, value))).toBe(value);
    }
  });

  it("stores the format version and key id, never the plaintext", () => {
    const stored = encryptSecret(ring, CONTEXT, "hunter2");
    expect(stored).toMatch(/^v1:k1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(stored).not.toContain("hunter2");
    expect(secretKeyId(stored)).toBe("k1");
  });

  it("uses a fresh IV each time", () => {
    expect(encryptSecret(ring, CONTEXT, "same")).not.toBe(encryptSecret(ring, CONTEXT, "same"));
  });

  it("refuses a value moved to another app or variable", () => {
    const stored = encryptSecret(ring, CONTEXT, "x");
    expect(failure(() => decryptSecret(ring, "app-2/DATABASE_URL", stored)).reason).toBe(
      "TAMPERED",
    );
  });

  it("refuses a modified value", () => {
    const stored = encryptSecret(ring, CONTEXT, "some secret");
    const parts = stored.split(":");
    const body = Buffer.from(parts[3]!, "base64url");
    body[0]! ^= 1;
    parts[3] = body.toString("base64url");
    expect(failure(() => decryptSecret(ring, CONTEXT, parts.join(":"))).reason).toBe("TAMPERED");
  });

  it("refuses an unknown key id and a malformed value", () => {
    const other = parseKeyring(`k9:${key()}`);
    const err = failure(() => decryptSecret(ring, CONTEXT, encryptSecret(other, CONTEXT, "x")));
    expect(err).toMatchObject({ reason: "UNKNOWN_KEY", keyId: "k9" });
    expect(failure(() => decryptSecret(ring, CONTEXT, "plain text")).reason).toBe("MALFORMED");
    expect(failure(() => decryptSecret(ring, CONTEXT, "v1:k1:AA:AA")).reason).toBe("MALFORMED");
    expect(secretKeyId("plain")).toBeNull();
  });

  it("refuses the same key id with different key material", () => {
    const stored = encryptSecret(ring, CONTEXT, "x");
    const impostor = parseKeyring(`k1:${key()}`);
    expect(failure(() => decryptSecret(impostor, CONTEXT, stored)).reason).toBe("TAMPERED");
  });
});

describe("reencryptSecret", () => {
  it("moves a value to the current key; old key still listed decrypts it", () => {
    const oldKey = key();
    const before = parseKeyring(`old:${oldKey}`);
    const stored = encryptSecret(before, CONTEXT, "rotate me");
    const after = parseKeyring(`new:${key()},old:${oldKey}`);
    const rotated = reencryptSecret(after, CONTEXT, stored);
    expect(secretKeyId(rotated)).toBe("new");
    expect(
      decryptSecret(
        parseKeyring(`new:${Buffer.from(after.current.key).toString("base64")}`),
        CONTEXT,
        rotated,
      ),
    ).toBe("rotate me");
  });
});

describe("secretPlaintextBytes", () => {
  it("reads the UTF-8 size without decrypting", () => {
    expect(secretPlaintextBytes(encryptSecret(ring, CONTEXT, ""))).toBe(0);
    expect(secretPlaintextBytes(encryptSecret(ring, CONTEXT, "héllo"))).toBe(6);
    expect(secretPlaintextBytes("plain")).toBeNull();
  });
});
