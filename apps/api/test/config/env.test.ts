import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

const DATABASE_URL = "postgresql://u:p@127.0.0.1:5433/db";

describe("loadConfig", () => {
  it("defaults to loopback, port 3001, info logs", () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      host: "127.0.0.1",
      port: 3001,
      logLevel: "info",
      databaseUrl: DATABASE_URL,
    });
  });

  it("reads overrides from env", () => {
    expect(
      loadConfig({ DATABASE_URL, API_HOST: "0.0.0.0", API_PORT: "8000", LOG_LEVEL: "debug" }),
    ).toMatchObject({ host: "0.0.0.0", port: 8000, logLevel: "debug" });
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("names API_PORT in the error for a bad port", () => {
    expect(() => loadConfig({ DATABASE_URL, API_PORT: "nope" })).toThrow(/API_PORT/);
  });
});
