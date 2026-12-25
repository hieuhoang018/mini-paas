import { describe, expect, it } from "vitest";
import { signInErrorMessage } from "../../../src/lib/format/sign-in";

describe("signInErrorMessage", () => {
  it.each(["not_invited", "disabled", "expired", "cancelled", "github", "rate_limited"])(
    "has a specific message for %s",
    (reason) => {
      expect(signInErrorMessage(reason)).not.toBe(signInErrorMessage("unknown"));
    },
  );

  it("has nothing to say without an error, and a generic line for unknown ones", () => {
    expect(signInErrorMessage(undefined)).toBeNull();
    expect(signInErrorMessage("<script>")).toBe("Sign-in didn't finish. Try again.");
  });
});
