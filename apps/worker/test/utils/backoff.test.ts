import { describe, expect, it } from "vitest";
import { retryDelayMs } from "../../src/utils/backoff.js";

describe("retryDelayMs", () => {
  it("doubles from 5s per attempt", () => {
    expect([1, 2, 3, 4].map((n) => retryDelayMs(n))).toEqual([5_000, 10_000, 20_000, 40_000]);
  });

  it("caps at 5 minutes", () => {
    expect(retryDelayMs(20)).toBe(300_000);
  });
});
