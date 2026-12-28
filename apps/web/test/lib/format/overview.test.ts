import { describe, expect, it } from "vitest";
import {
  chartMax,
  dayLabel,
  formatRate,
  jobKindLabel,
  jobStatusView,
} from "../../../src/lib/format/overview";
import { formatDurationMs } from "../../../src/lib/format/time";

describe("overview format", () => {
  it("labels jobs and their status, with retries", () => {
    expect(jobKindLabel("DEPLOY_BUILD")).toBe("Build deploy");
    expect(jobStatusView("PENDING", null)).toEqual({ label: "Queued", tone: "progress" });
    expect(jobStatusView("PENDING", "K8S_UNAVAILABLE")).toEqual({
      label: "Retrying",
      tone: "progress",
    });
    expect(jobStatusView("CLAIMED", null).label).toBe("Running");
    expect(jobStatusView("FAILED", "INVALID_SPEC").tone).toBe("failed");
  });

  it("formats rates, days, and durations", () => {
    expect(formatRate(0.9643)).toBe("96.4%");
    expect(formatRate(1)).toBe("100%");
    expect(formatRate(null)).toBe("—");
    expect(dayLabel("2026-12-28")).toBe("Dec 28");
    expect(formatDurationMs(34_000)).toBe("34s");
    expect(formatDurationMs(4_200)).toBe("4.2s");
    expect(formatDurationMs(65_000)).toBe("1m 05s");
  });

  it("scales the chart to the busiest day, at least 1", () => {
    expect(chartMax([])).toBe(1);
    expect(
      chartMax([
        { date: "a", ready: 2, failed: 1 },
        { date: "b", ready: 0, failed: 0 },
      ]),
    ).toBe(3);
  });
});
