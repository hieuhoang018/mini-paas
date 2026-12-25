import { describe, expect, it } from "vitest";
import { devOriginPolicy, exactOriginPolicy } from "../../src/utils/origin-policy.js";

describe("origin policies", () => {
  it("github mode: only the exact dashboard origin, and it's required", () => {
    const allowed = exactOriginPolicy("https://paas.example.com");
    expect(allowed("https://paas.example.com")).toBe(true);
    for (const o of [
      undefined,
      "null",
      "https://paas.example.com.evil.test",
      "http://paas.example.com",
    ]) {
      expect(allowed(o)).toBe(false);
    }
  });

  it("dev mode: no Origin (curl) or a loopback page; never a foreign site", () => {
    for (const o of [
      undefined,
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://[::1]:3000",
    ]) {
      expect(devOriginPolicy(o)).toBe(true);
    }
    for (const o of ["https://evil.example", "null", "file://", "http://localhost.evil.test"]) {
      expect(devOriginPolicy(o)).toBe(false);
    }
  });
});
