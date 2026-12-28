import { describe, expect, it } from "vitest";
import { withTimeout } from "../../src/utils/with-timeout.js";

describe("withTimeout", () => {
  it("passes through a promise that settles in time", async () => {
    await expect(withTimeout(Promise.resolve(42), 50)).resolves.toBe(42);
    await expect(withTimeout(Promise.reject(new Error("boom")), 50)).rejects.toThrow("boom");
  });

  it("rejects a promise that takes too long", async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toThrow(/timed out after 10ms/);
  });
});
