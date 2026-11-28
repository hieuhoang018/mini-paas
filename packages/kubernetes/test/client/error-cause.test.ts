import { describe, expect, it } from "vitest";
import { httpStatusCode, networkErrorCode } from "../../src/client/error-cause.js";

describe("error cause helpers", () => {
  it("finds a network code in the cause chain", () => {
    const err = new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    expect(networkErrorCode(err)).toBe("ECONNRESET");
  });

  it("ignores non-network string codes like Prisma's", () => {
    expect(networkErrorCode({ code: "P2002" })).toBeUndefined();
  });

  it("reads an HTTP status only when it's a valid number", () => {
    expect(httpStatusCode({ code: 404 })).toBe(404);
    expect(httpStatusCode({ code: "ECONNREFUSED" })).toBeUndefined();
    expect(httpStatusCode({ code: 0 })).toBeUndefined();
  });
});
