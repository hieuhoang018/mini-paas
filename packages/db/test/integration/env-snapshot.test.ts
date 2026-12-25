// Pure, but lives with the db package's only test suite.
import { describe, expect, it } from "vitest";
import { envSecretContext, parseEnvSnapshot } from "../../src/env/env-snapshot.js";

describe("parseEnvSnapshot", () => {
  it("reads plain and encrypted entries", () => {
    expect(
      parseEnvSnapshot([
        { name: "A", value: "1" },
        { name: "B", encryptedValue: "v1:k:x:y" },
      ]),
    ).toEqual([
      { name: "A", value: "1" },
      { name: "B", encryptedValue: "v1:k:x:y" },
    ]);
    expect(parseEnvSnapshot([])).toEqual([]);
  });

  it.each([
    ["not an array", { A: "1" }],
    ["no name", [{ value: "1" }]],
    ["both values", [{ name: "A", value: "1", encryptedValue: "v1:k:x:y" }]],
    ["neither value", [{ name: "A" }]],
  ])("refuses %s", (_label, json) => {
    expect(() => parseEnvSnapshot(json)).toThrow();
  });

  it("never echoes values in errors", () => {
    expect(() => parseEnvSnapshot([{ name: "A", value: 42, encryptedValue: "secret!" }])).toThrow(
      /^(?!.*secret!).*$/,
    );
  });

  it("binds secrets to app and name", () => {
    expect(envSecretContext("app-1", "TOKEN")).toBe("app-1/TOKEN");
  });
});
