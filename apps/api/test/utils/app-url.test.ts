import { describe, expect, it } from "vitest";
import { appHostname, publicAppUrl } from "../../src/utils/app-url.js";

describe("app URLs", () => {
  it("builds <slug>.<domain> hostnames", () => {
    expect(appHostname("web", "localhost")).toBe("web.localhost");
  });

  it("includes the port unless it is 80", () => {
    expect(publicAppUrl("web.localhost", 8080)).toBe("http://web.localhost:8080");
    expect(publicAppUrl("web.example.com", 80)).toBe("http://web.example.com");
  });
});
