import { describe, expect, it } from "vitest";
import { logQuerySchema } from "../../src/schemas/log.schemas.js";

describe("logQuerySchema", () => {
  it("defaults to the last 200 lines of the current container", () => {
    expect(logQuerySchema.parse({})).toEqual({ tail: 200, previous: false });
  });

  it("coerces query strings", () => {
    expect(logQuerySchema.parse({ tail: "50", previous: "true" })).toEqual({
      tail: 50,
      previous: true,
    });
  });

  it.each([{ tail: "0" }, { tail: "1001" }, { tail: "abc" }, { previous: "yes" }, { since: "1h" }])(
    "rejects %j",
    (input) => {
      expect(logQuerySchema.safeParse(input).success).toBe(false);
    },
  );
});
