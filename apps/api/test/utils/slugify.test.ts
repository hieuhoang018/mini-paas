import { describe, expect, it } from "vitest";
import { slugify } from "../../src/utils/slugify.js";

describe("slugify", () => {
  it.each([
    ["My Cool App!", "my-cool-app"],
    ["  spaced   out  ", "spaced-out"],
    ["Café Déjà Vu", "cafe-deja-vu"],
    ["API_v2.service", "api-v2-service"],
    ["---", ""],
    ["日本語", ""],
  ])("%j → %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("caps length at 40 without a trailing dash", () => {
    const slug = slugify(`${"a".repeat(39)} b`);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
  });
});
