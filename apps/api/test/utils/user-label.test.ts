import { describe, expect, it } from "vitest";
import { userLabel } from "../../src/utils/user-label.js";

describe("userLabel", () => {
  it("prefers the display name", () => {
    expect(userLabel({ displayName: "Octo Cat", email: "octo@example.test" })).toBe("Octo Cat");
  });

  it("falls back to the email, also for a blank display name", () => {
    expect(userLabel({ displayName: null, email: "octo@example.test" })).toBe("octo@example.test");
    expect(userLabel({ displayName: "  ", email: "octo@example.test" })).toBe("octo@example.test");
  });

  it("has a placeholder when there is neither", () => {
    expect(userLabel({ displayName: null, email: null })).toBe("Unknown user");
  });
});
