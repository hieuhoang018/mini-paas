import { describe, expect, it } from "vitest";
import { createSignedValueCodec } from "../../src/utils/signed-value.js";

const isText = (v: unknown): v is { s: string } => typeof (v as { s?: unknown })?.s === "string";
const NOW = new Date("2026-12-24T12:00:00Z");
const LATER = new Date(NOW.getTime() + 60_000);

describe("signed values", () => {
  it("round-trips until expiry", () => {
    const codec = createSignedValueCodec(isText);
    const signed = codec.encode({ s: "hi" }, LATER);
    expect(codec.decode(signed, NOW)).toEqual({ s: "hi" });
    expect(codec.decode(signed, LATER)).toBeNull();
  });

  it("rejects tampering, other keys, wrong shapes, and junk", () => {
    const codec = createSignedValueCodec(isText);
    const signed = codec.encode({ s: "hi" }, LATER);
    const [payload, mac] = signed.split(".");
    const forged = Buffer.from(JSON.stringify({ v: { s: "admin" }, e: LATER.getTime() })).toString(
      "base64url",
    );
    expect(codec.decode(`${forged}.${mac}`, NOW)).toBeNull();
    expect(createSignedValueCodec(isText).decode(signed, NOW)).toBeNull();
    expect(
      createSignedValueCodec((v): v is number => typeof v === "number").decode(signed, NOW),
    ).toBeNull();
    for (const junk of [undefined, "", "a", `${payload}.${mac}.x`, `${payload}.`]) {
      expect(codec.decode(junk, NOW)).toBeNull();
    }
  });
});
