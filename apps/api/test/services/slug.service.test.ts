import { describe, expect, it } from "vitest";
import { ValidationError } from "../../src/errors/validation.error.js";
import { resolveAppSlug, resolveSlug } from "../../src/services/slug.service.js";

describe("slug resolution", () => {
  it("prefers the explicit slug, else derives from the name", () => {
    expect(resolveSlug("given", "Ignored Name")).toBe("given");
    expect(resolveSlug(undefined, "My App")).toBe("my-app");
  });

  it("fails when nothing usable can be derived", () => {
    expect(() => resolveSlug(undefined, "!!!")).toThrow(ValidationError);
  });

  it("rejects reserved app slugs even when derived from the name", () => {
    const err = (() => {
      try {
        resolveAppSlug(undefined, "API");
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual({
      issues: [{ path: "slug", message: '"api" is reserved; provide a different slug' }],
    });
    expect(resolveSlug(undefined, "API")).toBe("api");
  });
});
