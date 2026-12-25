import { randomBytes } from "node:crypto";
import { encryptSecret, parseKeyring } from "@minipaas/secrets";
import { describe, expect, it } from "vitest";
import { SecretsUnavailableError } from "../../src/errors/secrets-unavailable.error.js";
import { resolveEnv } from "../../src/services/env-resolver.service.js";

const APP = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const keyring = parseKeyring(`k1:${randomBytes(32).toString("base64")}`);
const secret = (name: string, value: string, app = APP) =>
  ({ name, encryptedValue: encryptSecret(keyring, `${app}/${name}`, value) }) as const;

function reasonOf(fn: () => unknown) {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(SecretsUnavailableError);
    return (err as SecretsUnavailableError).reason;
  }
  throw new Error("expected SecretsUnavailableError");
}

describe("resolveEnv", () => {
  it("returns plain values and decrypted secrets", () => {
    expect(resolveEnv(APP, [{ name: "A", value: "1" }, secret("B", "two")], keyring)).toEqual({
      A: "1",
      B: "two",
    });
  });

  it("needs no key when there are no secrets", () => {
    expect(resolveEnv(APP, [{ name: "A", value: "1" }], null)).toEqual({ A: "1" });
  });

  it("refuses secrets without a key, with an unknown key, or moved from another app or name", () => {
    expect(reasonOf(() => resolveEnv(APP, [secret("B", "x")], null))).toBe("NOT_CONFIGURED");
    const other = parseKeyring(`k9:${randomBytes(32).toString("base64")}`);
    expect(reasonOf(() => resolveEnv(APP, [secret("B", "x")], other))).toBe("UNKNOWN_KEY");
    const moved = { ...secret("B", "x", "another-app"), name: "B" };
    expect(reasonOf(() => resolveEnv(APP, [moved], keyring))).toBe("TAMPERED");
    const renamed = { ...secret("B", "x"), name: "C" };
    expect(reasonOf(() => resolveEnv(APP, [renamed], keyring))).toBe("TAMPERED");
  });

  it("names the variable but never the value in errors", () => {
    try {
      resolveEnv(APP, [secret("TOKEN", "s3cret")], null);
    } catch (err) {
      expect((err as Error).message).toContain("TOKEN");
      expect((err as Error).message).not.toContain("s3cret");
    }
  });
});
