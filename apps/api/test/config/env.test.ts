import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

describe("loadConfig", () => {
  it("defaults to loopback, port 3001, info logs", () => {
    expect(loadConfig({})).toEqual({ host: "127.0.0.1", port: 3001, logLevel: "info" });
  });

  it("reads overrides from env", () => {
    expect(loadConfig({ API_HOST: "0.0.0.0", API_PORT: "8000", LOG_LEVEL: "debug" })).toEqual({
      host: "0.0.0.0",
      port: 8000,
      logLevel: "debug",
    });
  });

  it("names API_PORT in the error for a bad port", () => {
    expect(() => loadConfig({ API_PORT: "nope" })).toThrow(/API_PORT/);
  });
});
