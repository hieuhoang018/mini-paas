import { describe, expect, it } from "vitest";
import { apiErrorFromBody, isApiError } from "../../../src/lib/api/api-error";

describe("apiErrorFromBody", () => {
  it("keeps the API's code, message, and field issues", () => {
    const err = apiErrorFromBody(400, {
      error: {
        code: "VALIDATION_FAILED",
        message: "Request validation failed",
        details: { issues: [{ path: "image", message: "Invalid image reference" }] },
      },
    });
    expect(isApiError(err)).toBe(true);
    expect(err).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    expect(err.fieldErrors()).toEqual({ image: "Invalid image reference" });
  });

  it("never shows an unexpected body to the user", () => {
    const err = apiErrorFromBody(502, "<html>Bad gateway</html>");
    expect(err.code).toBe("UNEXPECTED_RESPONSE");
    expect(err.message).not.toContain("<html>");
  });
});
