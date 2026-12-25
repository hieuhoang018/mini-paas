import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../../src/utils/rate-limiter.js";

describe("createRateLimiter", () => {
  it("allows `limit` attempts per key per window", () => {
    let time = 0;
    const limiter = createRateLimiter(2, 1000, () => time);
    expect([limiter.attempt("a"), limiter.attempt("a"), limiter.attempt("a")]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.attempt("b")).toBe(true);
    time = 1000;
    expect(limiter.attempt("a")).toBe(true);
  });
});
