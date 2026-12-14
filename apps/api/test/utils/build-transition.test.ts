import { describe, expect, it } from "vitest";
import { isBuildAdvance, isFinished } from "../../src/utils/build-transition.js";

describe("build transitions", () => {
  it.each([
    ["QUEUED", "IN_PROGRESS", true],
    ["QUEUED", "SUCCEEDED", true],
    ["IN_PROGRESS", "FAILED", true],
    ["IN_PROGRESS", "QUEUED", false],
    ["QUEUED", "QUEUED", false],
    ["SUCCEEDED", "IN_PROGRESS", false],
    ["SUCCEEDED", "FAILED", false],
    ["FAILED", "SUCCEEDED", false],
    ["CANCELLED", "SUCCEEDED", false],
  ] as const)("%s → %s advances: %s", (from, to, expected) => {
    expect(isBuildAdvance(from, to)).toBe(expected);
  });

  it("knows which statuses are final", () => {
    expect(["SUCCEEDED", "FAILED", "CANCELLED"].every((s) => isFinished(s as never))).toBe(true);
    expect(isFinished("QUEUED") || isFinished("IN_PROGRESS")).toBe(false);
  });
});
