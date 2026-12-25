import { describe, expect, it } from "vitest";
import { toEnvVarDto } from "../../src/mappers/env-var.mapper.js";

const updatedAt = new Date("2026-12-25T10:00:00Z");

describe("toEnvVarDto", () => {
  it("returns plain values and hides secrets", () => {
    expect(
      toEnvVarDto({ name: "A", secret: false, value: "1", encryptedValue: null, updatedAt }),
    ).toEqual({
      name: "A",
      secret: false,
      value: "1",
      updatedAt: "2026-12-25T10:00:00.000Z",
    });
    const dto = toEnvVarDto({
      name: "B",
      secret: true,
      value: null,
      encryptedValue: "v1:k1:a:b",
      updatedAt,
    });
    expect(dto).toEqual({
      name: "B",
      secret: true,
      value: null,
      updatedAt: "2026-12-25T10:00:00.000Z",
    });
    expect(JSON.stringify(dto)).not.toContain("v1:k1");
  });
});
