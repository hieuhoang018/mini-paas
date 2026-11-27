import { describe, expect, it } from "vitest";
import { sleep } from "../../src/utils/sleep.js";

describe("sleep", () => {
  it("resolves early without throwing when aborted", async () => {
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(), 10);
    await expect(sleep(10_000, controller.signal)).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});
