import { describe, expect, it } from "vitest";
import { parsePort } from "../../src/utils/parse-port.js";

describe("parsePort", () => {
  it.each([undefined, ""])("falls back when value is %j", (value) => {
    expect(parsePort(value, 3001)).toBe(3001);
  });

  it.each([
    ["1", 1],
    ["8080", 8080],
    ["65535", 65535],
  ])("parses %s", (value, expected) => {
    expect(parsePort(value, 3001)).toBe(expected);
  });

  it.each(["0", "65536", "abc", "3.5", "-1"])("rejects %s", (value) => {
    expect(() => parsePort(value, 3001, "API_PORT")).toThrow(/API_PORT/);
  });
});
