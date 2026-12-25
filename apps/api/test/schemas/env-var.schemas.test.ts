import { describe, expect, it } from "vitest";
import { replaceEnvVarsBodySchema } from "../../src/schemas/env-var.schemas.js";

const parse = (variables: unknown) => replaceEnvVarsBodySchema.safeParse({ variables });

describe("replaceEnvVarsBodySchema", () => {
  it("accepts plain values, new secrets, and kept secrets", () => {
    expect(
      parse([
        { name: "LOG_FORMAT", secret: false, value: "json" },
        { name: "DATABASE_URL", secret: true, value: "postgres://x" },
        { name: "API_KEY", secret: true, keep: true },
        { name: "EMPTY", secret: false, value: "" },
      ]).success,
    ).toBe(true);
    expect(parse([]).success).toBe(true);
  });

  it.each([
    ["a lowercase name", [{ name: "lower", secret: false, value: "x" }]],
    ["a reserved name", [{ name: "KUBERNETES_PORT", secret: false, value: "x" }]],
    ["a MINIPAAS_ name", [{ name: "MINIPAAS_X", secret: true, value: "x" }]],
    ["keep on a plain variable", [{ name: "A", secret: false, keep: true }]],
    ["keep with a value", [{ name: "A", secret: true, keep: true, value: "x" }]],
    ["a missing value", [{ name: "A", secret: false }]],
    ["an oversized value", [{ name: "A", secret: false, value: "x".repeat(8 * 1024 + 1) }]],
    ["a NUL character", [{ name: "A", secret: false, value: "a\0b" }]],
    ["unknown fields", [{ name: "A", secret: false, value: "x", extra: 1 }]],
    [
      "51 variables",
      Array.from({ length: 51 }, (_, i) => ({ name: `V${i}`, secret: false, value: "" })),
    ],
  ])("refuses %s", (_label, variables) => {
    expect(parse(variables).success).toBe(false);
  });

  it("refuses duplicates, pointing at the second one", () => {
    const result = parse([
      { name: "A", secret: false, value: "1" },
      { name: "A", secret: true, value: "2" },
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["variables", 1, "name"]);
  });

  it("never echoes a value in an issue message", () => {
    const result = parse([{ name: "bad", secret: true, value: "s3cret-value\0" }]);
    expect(JSON.stringify(result.error?.issues)).not.toContain("s3cret-value");
  });
});
