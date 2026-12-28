import { describe, expect, it } from "vitest";
import { fillDays, windowStart } from "../../src/utils/fill-days.js";

const NOW = new Date("2026-12-28T15:30:00.000Z");

describe("fillDays", () => {
  it("lists every UTC day of the window, oldest first, filling gaps with zero", () => {
    expect(fillDays([{ date: "2026-12-27", ready: 3, failed: 1 }], NOW, 3)).toEqual([
      { date: "2026-12-26", ready: 0, failed: 0 },
      { date: "2026-12-27", ready: 3, failed: 1 },
      { date: "2026-12-28", ready: 0, failed: 0 },
    ]);
  });

  it("starts the window at midnight UTC of its first day", () => {
    expect(windowStart(NOW, 14).toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(fillDays([], NOW, 14)[0]?.date).toBe("2026-12-15");
  });
});
