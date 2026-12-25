import { describe, expect, it } from "vitest";
import { BadRequestError } from "../../src/errors/bad-request.error.js";
import { ValidationError } from "../../src/errors/validation.error.js";
import { planChangesNothing, planEnvChange } from "../../src/services/env-var-plan.js";
import type { StoredEnvVar } from "../../src/types/env-var.types.js";

const T = new Date("2026-12-25T00:00:00Z");
const plain = (name: string, value: string): StoredEnvVar => ({
  name,
  secret: false,
  value,
  encryptedValue: null,
  updatedAt: T,
});
/** A stored secret whose ciphertext body decodes to `bytes` + 16 tag bytes. */
const secret = (name: string, bytes = 4): StoredEnvVar => ({
  name,
  secret: true,
  value: null,
  encryptedValue: `v1:k1:${Buffer.alloc(12).toString("base64url")}:${Buffer.alloc(bytes + 16).toString("base64url")}`,
  updatedAt: T,
});
const encrypt = (name: string, value: string) => `enc(${name}=${value.length})`;

describe("planEnvChange", () => {
  it("adds, updates, removes, and skips what didn't change", () => {
    const plan = planEnvChange(
      [
        plain("SAME", "1"),
        plain("CHANGED", "a"),
        secret("KEPT"),
        secret("REPLACED"),
        plain("GONE", "x"),
      ],
      [
        { name: "SAME", secret: false, value: "1" },
        { name: "CHANGED", secret: false, value: "b" },
        { name: "KEPT", secret: true, keep: true },
        { name: "REPLACED", secret: true, value: "new" },
        { name: "NEW", secret: false, value: "n" },
      ],
      encrypt,
    );
    expect(plan.upsert).toEqual([
      { name: "CHANGED", secret: false, value: "b", encryptedValue: null },
      { name: "REPLACED", secret: true, value: null, encryptedValue: "enc(REPLACED=3)" },
      { name: "NEW", secret: false, value: "n", encryptedValue: null },
    ]);
    expect(plan.remove).toEqual(["GONE"]);
    expect(plan.audit).toEqual({
      added: ["NEW"],
      updated: ["CHANGED", "REPLACED"],
      removed: ["GONE"],
    });
  });

  it("switches a variable's kind when given a value", () => {
    const plan = planEnvChange(
      [plain("A", "1"), secret("B")],
      [
        { name: "A", secret: true, value: "1" },
        { name: "B", secret: false, value: "2" },
      ],
      encrypt,
    );
    expect(plan.upsert.map((r) => [r.name, r.secret])).toEqual([
      ["A", true],
      ["B", false],
    ]);
    expect(plan.audit.updated).toEqual(["A", "B"]);
  });

  it("refuses to keep something that isn't a stored secret", () => {
    for (const existing of [[], [plain("A", "1")]]) {
      expect(() =>
        planEnvChange(existing, [{ name: "A", secret: true, keep: true }], encrypt),
      ).toThrow(BadRequestError);
    }
  });

  it("counts kept secrets toward the total size", () => {
    const big = "x".repeat(8 * 1024);
    const items = Array.from({ length: 7 }, (_, i) => ({
      name: `V${i}`,
      secret: false as const,
      value: big,
    }));
    expect(() =>
      planEnvChange(
        [secret("KEPT", 8 * 1024 + 1)],
        [...items, { name: "KEPT", secret: true, keep: true }],
        encrypt,
      ),
    ).toThrow(ValidationError);
    expect(() =>
      planEnvChange(
        [secret("KEPT", 8 * 1024)],
        [...items, { name: "KEPT", secret: true, keep: true }],
        encrypt,
      ),
    ).not.toThrow();
  });

  it("reports when nothing changes", () => {
    const plan = planEnvChange(
      [plain("A", "1"), secret("B")],
      [
        { name: "A", secret: false, value: "1" },
        { name: "B", secret: true, keep: true },
      ],
      encrypt,
    );
    expect(planChangesNothing(plan)).toBe(true);
    expect(plan.audit).toEqual({ added: [], updated: [], removed: [] });
  });
});
