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
      auth: {
        mode: "dev",
        devAdminEmail: "admin@localhost",
        dashboardOrigin: "http://localhost:3000",
      },
      kubeContext: "k3d-minipaas",
      github: null,
      registryUrl: "https://ghcr.io",
      envKeyring: null,
      limits: {
        projectsPerUser: 5,
        appsPerProject: 10,
        projectQuota: { cpuMillicores: 4000, memoryMiB: 8192, pods: 20 },
      },
    });
  });

  it("reads limits and refuses ones that aren't positive integers", () => {
    expect(
      loadConfig({
        DATABASE_URL,
        MAX_PROJECTS_PER_USER: "2",
        MAX_APPS_PER_PROJECT: "3",
        PROJECT_QUOTA_CPU_MILLICORES: "1500",
        PROJECT_QUOTA_MEMORY_MIB: "2048",
        PROJECT_QUOTA_PODS: "6",
      }).limits,
    ).toEqual({
      projectsPerUser: 2,
      appsPerProject: 3,
      projectQuota: { cpuMillicores: 1500, memoryMiB: 2048, pods: 6 },
    });
    expect(() => loadConfig({ DATABASE_URL, MAX_APPS_PER_PROJECT: "0" })).toThrow(
      /MAX_APPS_PER_PROJECT/,
    );
    expect(() => loadConfig({ DATABASE_URL, PROJECT_QUOTA_MEMORY_MIB: "1.5" })).toThrow(
      /PROJECT_QUOTA_MEMORY_MIB/,
    );
  });

  it("reads ENV_ENCRYPTION_KEYS; a bad value fails without being echoed", () => {
    const key = Buffer.alloc(32, 1).toString("base64");
    expect(loadConfig({ DATABASE_URL, ENV_ENCRYPTION_KEYS: `k1:${key}` }).envKeyring?.ids).toEqual([
      "k1",
    ]);
    expect(() => loadConfig({ DATABASE_URL, ENV_ENCRYPTION_KEYS: "k1:c2hvcnQ=" })).toThrow(
      /^(?!.*c2hvcnQ).*ENV_ENCRYPTION_KEYS/,
    );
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

  it("lets AUTH_MODE=github bind any host", () => {
    expect(
      loadConfig({
        DATABASE_URL,
        API_HOST: "0.0.0.0",
        AUTH_MODE: "github",
        GITHUB_APP_CLIENT_ID: "Iv23abc",
        GITHUB_APP_CLIENT_SECRET: "s3cret",
        DASHBOARD_ORIGIN: "https://paas.example.com",
        BOOTSTRAP_ADMIN_GITHUB_LOGIN: "Octo",
      }),
    ).toMatchObject({ host: "0.0.0.0", auth: { mode: "github", bootstrapAdminLogin: "octo" } });
  });

  it("names the variable in port errors", () => {
    expect(() => loadConfig({ DATABASE_URL, API_PORT: "nope" })).toThrow(/API_PORT/);
    expect(() => loadConfig({ DATABASE_URL, APP_PUBLIC_PORT: "0" })).toThrow(/APP_PUBLIC_PORT/);
  });
});
