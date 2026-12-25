import { describe, expect, it } from "vitest";
import { loadAuthConfig, parseDashboardOrigin } from "../../src/config/auth-env.js";

const GITHUB = {
  AUTH_MODE: "github",
  GITHUB_APP_CLIENT_ID: " Iv23abc ",
  GITHUB_APP_CLIENT_SECRET: "client-secret-value",
  DASHBOARD_ORIGIN: "https://paas.example.com/",
  BOOTSTRAP_ADMIN_GITHUB_LOGIN: "Octo-Cat",
};

describe("loadAuthConfig", () => {
  it("defaults to dev auth on loopback", () => {
    expect(loadAuthConfig({}, "127.0.0.1")).toEqual({
      mode: "dev",
      devAdminEmail: "admin@localhost",
      dashboardOrigin: "http://localhost:3000",
    });
  });

  it("fences dev auth to loopback and outside production", () => {
    expect(() => loadAuthConfig({}, "0.0.0.0")).toThrow(/dev auth/);
    expect(() => loadAuthConfig({ NODE_ENV: "production" }, "127.0.0.1")).toThrow(/production/);
  });

  it("reads the GitHub sign-in settings", () => {
    expect(loadAuthConfig(GITHUB, "0.0.0.0")).toEqual({
      mode: "github",
      dashboardOrigin: "https://paas.example.com",
      secureCookies: true,
      clientId: "Iv23abc",
      clientSecret: "client-secret-value",
      bootstrapAdminLogin: "octo-cat",
      webUrl: "https://github.com",
      apiUrl: "https://api.github.com",
    });
  });

  it("allows github mode in production", () => {
    expect(loadAuthConfig({ ...GITHUB, NODE_ENV: "production" }, "10.0.0.2").mode).toBe("github");
  });

  it("names every missing variable, never values", () => {
    const run = () =>
      loadAuthConfig({ AUTH_MODE: "github", GITHUB_APP_CLIENT_SECRET: "hidden" }, "127.0.0.1");
    expect(run).toThrow(/GITHUB_APP_CLIENT_ID, DASHBOARD_ORIGIN, BOOTSTRAP_ADMIN_GITHUB_LOGIN/);
    expect(run).not.toThrow(/hidden/);
  });

  it("rejects an unknown mode and a bad bootstrap login", () => {
    expect(() => loadAuthConfig({ AUTH_MODE: "none" }, "127.0.0.1")).toThrow(/AUTH_MODE/);
    expect(() =>
      loadAuthConfig({ ...GITHUB, BOOTSTRAP_ADMIN_GITHUB_LOGIN: "a b" }, "127.0.0.1"),
    ).toThrow(/BOOTSTRAP_ADMIN_GITHUB_LOGIN/);
  });

  it("drops Secure only for a plain-http loopback dashboard", () => {
    const local = loadAuthConfig(
      { ...GITHUB, DASHBOARD_ORIGIN: "http://localhost:3000" },
      "127.0.0.1",
    );
    expect(local).toMatchObject({ dashboardOrigin: "http://localhost:3000", secureCookies: false });
  });
});

describe("parseDashboardOrigin", () => {
  it.each([
    ["http://127.0.0.1:3000", "http://127.0.0.1:3000", false],
    ["http://[::1]:3000", "http://[::1]:3000", false],
    ["https://paas.example.com", "https://paas.example.com", true],
  ])("accepts %s", (raw, origin, secure) => {
    expect(parseDashboardOrigin(raw)).toEqual({ origin, secure });
  });

  it.each(["http://paas.example.com", "https://x.test/app", "https://x.test?a=1", "nope"])(
    "rejects %s",
    (raw) => {
      expect(() => parseDashboardOrigin(raw)).toThrow(/DASHBOARD_ORIGIN/);
    },
  );
});
