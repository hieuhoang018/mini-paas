import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SecretsConfigError } from "../../src/errors/secrets-config.error.js";
import { parseKeyring } from "../../src/keyring/keyring.js";

const key = () => randomBytes(32).toString("base64");

describe("parseKeyring", () => {
  it("uses the first key to encrypt and knows every key", () => {
    const [a, b] = [key(), key()];
    const ring = parseKeyring(` k2:${a} , k1:${b} `);
    expect(ring.current.id).toBe("k2");
    expect(ring.current.key.equals(Buffer.from(a, "base64"))).toBe(true);
    expect(ring.find("k1")?.equals(Buffer.from(b, "base64"))).toBe(true);
    expect(ring.find("k3")).toBeUndefined();
    expect(ring.ids).toEqual(["k2", "k1"]);
  });

  it.each([
    ["", "has no keys"],
    ["nocolon", "<id>:<base64 key>"],
    [`bad id:${key()}`, "the id may use"],
    ["k1:c2hvcnQ=", "must be 32 bytes"],
    ["k1:not base64!!", "must be 32 bytes"],
  ])("refuses %j", (raw, message) => {
    expect(() => parseKeyring(raw)).toThrow(SecretsConfigError);
    expect(() => parseKeyring(raw)).toThrow(message);
  });

  it("refuses a repeated id", () => {
    expect(() => parseKeyring(`k1:${key()},k1:${key()}`)).toThrow('id "k1" is used twice');
  });

  it("never puts key material in errors", () => {
    const secret = randomBytes(31).toString("base64");
    try {
      parseKeyring(`k1:${secret}`, "MY_KEYS");
      expect.unreachable();
    } catch (err) {
      expect((err as Error).message).toContain("MY_KEYS");
      expect((err as Error).message).not.toContain(secret);
    }
  });
});
