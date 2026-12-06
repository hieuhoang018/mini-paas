import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

const DATABASE_URL = "postgresql://u:p@127.0.0.1:5433/db";

describe("loadConfig", () => {
  it("has safe local defaults", () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      host: "127.0.0.1",
      port: 3001,
      logLevel: "info",
      databaseUrl: DATABASE_URL,
      appDomain: "localhost",
      appPublicPort: 8080,
      devAdminEmail: "admin@localhost",
      kubeContext: "k3d-minipaas",
      github: null,
      registryUrl: "https://ghcr.io",
    });
  });

  it("reads overrides from env", () => {
    expect(
      loadConfig({
        DATABASE_URL,
        API_HOST: "::1",
        API_PORT: "8000",
        APP_DOMAIN: "apps.test",
        APP_PUBLIC_PORT: "80",
      }),
    ).toMatchObject({ host: "::1", port: 8000, appDomain: "apps.test", appPublicPort: 80 });
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("refuses to expose the API while only dev auth exists", () => {
    expect(() => loadConfig({ DATABASE_URL, API_HOST: "0.0.0.0" })).toThrow(/dev auth/);
  });

  it("refuses to run dev auth in production", () => {
    expect(() => loadConfig({ DATABASE_URL, NODE_ENV: "production" })).toThrow(/production/);
  });

  it("names the variable in port errors", () => {
    expect(() => loadConfig({ DATABASE_URL, API_PORT: "nope" })).toThrow(/API_PORT/);
    expect(() => loadConfig({ DATABASE_URL, APP_PUBLIC_PORT: "0" })).toThrow(/APP_PUBLIC_PORT/);
  });
});
