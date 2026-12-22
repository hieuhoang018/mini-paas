import { describe, expect, it } from "vitest";
import { loadGithubConfig, loadRegistryUrl } from "../../src/config/github-env.js";

const FULL = {
  GITHUB_APP_ID: " 123456 ",
  GITHUB_APP_SLUG: "minipaas-local",
  GITHUB_APP_PRIVATE_KEY_PATH: "/keys/minipaas.pem",
  GITHUB_WEBHOOK_SECRET: "0123456789abcdef0123456789abcdef",
};

describe("loadGithubConfig", () => {
  it("is off when no GitHub variable is set", () => {
    expect(loadGithubConfig({})).toBeNull();
    expect(loadGithubConfig({ GITHUB_APP_ID: "  " })).toBeNull();
  });

  it("reads a complete config, trimmed", () => {
    expect(loadGithubConfig(FULL)).toEqual({
      appId: "123456",
      appSlug: "minipaas-local",
      privateKeyPath: "/keys/minipaas.pem",
      webhookSecret: "0123456789abcdef0123456789abcdef",
      apiUrl: "https://api.github.com",
    });
  });

  it("reads GITHUB_API_URL, refusing plain http off loopback", () => {
    expect(loadGithubConfig({ ...FULL, GITHUB_API_URL: "http://127.0.0.1:4010" })?.apiUrl).toBe(
      "http://127.0.0.1:4010",
    );
    expect(() => loadGithubConfig({ ...FULL, GITHUB_API_URL: "http://example.com" })).toThrow(
      /GITHUB_API_URL/,
    );
  });

  it("names the missing variables without echoing values", () => {
    const run = () => loadGithubConfig({ GITHUB_APP_ID: "123456" });
    expect(run).toThrow(/GITHUB_APP_SLUG, GITHUB_APP_PRIVATE_KEY_PATH, GITHUB_WEBHOOK_SECRET/);
    expect(run).not.toThrow(/123456/);
  });

  it("requires a webhook secret of real length, without echoing it", () => {
    const run = () => loadGithubConfig({ ...FULL, GITHUB_WEBHOOK_SECRET: "short-secret" });
    expect(run).toThrow(/GITHUB_WEBHOOK_SECRET must be at least 20/);
    expect(run).not.toThrow(/short-secret/);
  });

  it("rejects a slug that isn't a URL name", () => {
    expect(() => loadGithubConfig({ ...FULL, GITHUB_APP_SLUG: "MiniPaaS App" })).toThrow(
      /GITHUB_APP_SLUG/,
    );
  });
});

describe("loadRegistryUrl", () => {
  it("defaults to GHCR and keeps only the origin", () => {
    expect(loadRegistryUrl({})).toBe("https://ghcr.io");
    expect(loadRegistryUrl({ REGISTRY_URL: "http://127.0.0.1:5000/" })).toBe(
      "http://127.0.0.1:5000",
    );
  });

  it.each(["ghcr.io", "ftp://ghcr.io", "https://ghcr.io/v2", "https://ghcr.io/?x=1"])(
    "rejects %j",
    (value) => {
      expect(() => loadRegistryUrl({ REGISTRY_URL: value })).toThrow(/REGISTRY_URL/);
    },
  );
});
