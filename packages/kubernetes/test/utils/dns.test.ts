import { describe, expect, it } from "vitest";
import { isDnsLabel, isDnsSubdomain } from "../../src/utils/dns.js";

describe("isDnsLabel", () => {
  it.each(["a", "mp-0f8fad5bd9cb", "a1-b2", "x".repeat(63)])("accepts %s", (v) => {
    expect(isDnsLabel(v)).toBe(true);
  });

  it.each(["", "-a", "a-", "A", "a_b", "a.b", "x".repeat(64), "../etc", "kube system"])(
    "rejects %j",
    (v) => {
      expect(isDnsLabel(v)).toBe(false);
    },
  );
});

describe("isDnsSubdomain", () => {
  it.each(["hello.localhost", "my-app.example.com", "localhost"])("accepts %s", (v) => {
    expect(isDnsSubdomain(v)).toBe(true);
  });

  it.each(["", "Hello.localhost", "a..b", ".a", "a.", "*.example.com", "a b.com"])(
    "rejects %j",
    (v) => {
      expect(isDnsSubdomain(v)).toBe(false);
    },
  );
});
