import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, parseKeyring, secretKeyId } from "@minipaas/secrets";
import { describe, expect, it } from "vitest";
import { needsReencrypt, reencryptSnapshot } from "../../src/services/env-reencrypt.service.js";

const oldKey = randomBytes(32).toString("base64");
const before = parseKeyring(`old:${oldKey}`);
const after = parseKeyring(`new:${randomBytes(32).toString("base64")},old:${oldKey}`);
const APP = "app-1";

describe("reencryptSnapshot", () => {
  it("moves secrets to the current key and leaves plain values alone", () => {
    const snapshot = [
      { name: "A", value: "plain" },
      { name: "B", encryptedValue: encryptSecret(before, `${APP}/B`, "s") },
    ];
    const { snapshot: next, changed } = reencryptSnapshot(after, APP, snapshot);
    expect(changed).toBe(true);
    expect(next[0]).toEqual({ name: "A", value: "plain" });
    const moved = (next[1] as { encryptedValue: string }).encryptedValue;
    expect(secretKeyId(moved)).toBe("new");
    expect(decryptSecret(after, `${APP}/B`, moved)).toBe("s");
  });

  it("changes nothing when every secret is already on the current key", () => {
    const snapshot = [{ name: "B", encryptedValue: encryptSecret(after, `${APP}/B`, "s") }];
    expect(reencryptSnapshot(after, APP, snapshot)).toEqual({ snapshot, changed: false });
    expect(needsReencrypt(after, snapshot[0]!.encryptedValue)).toBe(false);
  });
});
