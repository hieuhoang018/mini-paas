import { describe, expect, it } from "vitest";
import { toBuildStatus } from "../../src/webhooks/build-status.js";

describe("toBuildStatus", () => {
  it.each([
    ["requested", null, "QUEUED"],
    ["queued", null, "QUEUED"],
    ["waiting", null, "QUEUED"],
    ["in_progress", null, "IN_PROGRESS"],
    ["completed", "success", "SUCCEEDED"],
    ["completed", "failure", "FAILED"],
    ["completed", "timed_out", "FAILED"],
    ["completed", "startup_failure", "FAILED"],
    ["completed", "action_required", "FAILED"],
    ["completed", "cancelled", "CANCELLED"],
    ["completed", "skipped", "CANCELLED"],
    ["completed", "neutral", "CANCELLED"],
    ["completed", "stale", "CANCELLED"],
    ["completed", null, "CANCELLED"],
  ])("%s / %s → %s", (status, conclusion, expected) => {
    expect(toBuildStatus(status, conclusion)).toBe(expected);
  });

  it("only a successful completed run can deploy", () => {
    expect(toBuildStatus("in_progress", "success")).toBe("IN_PROGRESS");
  });
});
