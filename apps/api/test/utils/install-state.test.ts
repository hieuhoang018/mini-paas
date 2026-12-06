import { describe, expect, it } from "vitest";
import { createInstallStateSigner, INSTALL_STATE_TTL_MS } from "../../src/utils/install-state.js";

const KEY = Buffer.alloc(32, 7);
const NOW = new Date("2026-12-02T10:00:00Z");

describe("install state", () => {
  it("accepts its own state for the same user until it expires", () => {
    const signer = createInstallStateSigner(KEY);
    const { state, expiresAt } = signer.sign("user-1", NOW);
    expect(expiresAt.getTime() - NOW.getTime()).toBe(INSTALL_STATE_TTL_MS);
    expect(signer.verify(state, "user-1", NOW)).toBe(true);
    expect(signer.verify(state, "user-1", new Date(expiresAt.getTime() - 1))).toBe(true);
    expect(signer.verify(state, "user-1", expiresAt)).toBe(false);
  });

  it("rejects another user, another key, and tampering", () => {
    const signer = createInstallStateSigner(KEY);
    const { state } = signer.sign("user-1", NOW);
    expect(signer.verify(state, "user-2", NOW)).toBe(false);
    expect(createInstallStateSigner(Buffer.alloc(32, 8)).verify(state, "user-1", NOW)).toBe(false);

    const [payload, mac] = state.split(".") as [string, string];
    const forged = Buffer.from(JSON.stringify({ u: "user-2", e: 9e15, n: "x" })).toString(
      "base64url",
    );
    expect(signer.verify(`${forged}.${mac}`, "user-2", NOW)).toBe(false);
    expect(signer.verify(`${payload}.${mac}.x`, "user-1", NOW)).toBe(false);
  });

  it.each(["", ".", "abc", "a.b", "a.", ".b"])("rejects %j", (state) => {
    expect(createInstallStateSigner(KEY).verify(state, "user-1", NOW)).toBe(false);
  });

  it("makes a different state each time", () => {
    const signer = createInstallStateSigner(KEY);
    expect(signer.sign("u", NOW).state).not.toBe(signer.sign("u", NOW).state);
  });
});
