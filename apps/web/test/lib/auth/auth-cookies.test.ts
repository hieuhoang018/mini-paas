import { describe, expect, it } from "vitest";
import { authCookieHeader } from "../../../src/lib/auth/auth-cookies";

describe("authCookieHeader", () => {
  it("keeps only the session and sign-in cookies", () => {
    expect(authCookieHeader("a=1; mp_session=tok;mp_oauth=sig ; b=2")).toBe(
      "mp_session=tok; mp_oauth=sig",
    );
  });

  it("returns null when there are none", () => {
    expect(authCookieHeader(null)).toBeNull();
    expect(authCookieHeader("")).toBeNull();
    expect(authCookieHeader("theme=dark; mp_session_x=1; mp_session")).toBeNull();
  });
});
