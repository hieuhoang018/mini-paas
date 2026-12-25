import { describe, expect, it } from "vitest";
import { clearCookie, parseCookies, serializeCookie } from "../../src/utils/cookies.js";

describe("cookies", () => {
  it("parses a Cookie header, first occurrence winning", () => {
    const cookies = parseCookies("a=1; mp_session=abc_-.; a=2; junk; =x");
    expect(cookies.get("a")).toBe("1");
    expect(cookies.get("mp_session")).toBe("abc_-.");
    expect(parseCookies(undefined).size).toBe(0);
  });

  it("always sets HttpOnly, SameSite=Lax, and Path=/", () => {
    expect(serializeCookie("mp_session", "tok", { secure: true, maxAgeSeconds: 60 })).toBe(
      "mp_session=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=60; Secure",
    );
    expect(clearCookie("mp_session", false)).toBe(
      "mp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    );
  });

  it("refuses values that could inject attributes", () => {
    expect(() => serializeCookie("x", "a; Domain=evil", { secure: false })).toThrow(/unsafe/);
  });
});
