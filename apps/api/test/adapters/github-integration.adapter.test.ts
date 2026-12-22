import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createGithubIntegration } from "../../src/adapters/github/github-integration.adapter.js";

const dir = mkdtempSync(join(tmpdir(), "minipaas-gh-"));

describe("createGithubIntegration", () => {
  it("reads the key file and builds the client", () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const path = join(dir, "app.pem");
    writeFileSync(path, privateKey.export({ type: "pkcs1", format: "pem" }));
    const github = createGithubIntegration({
      appId: "1",
      appSlug: "minipaas-test",
      privateKeyPath: path,
      webhookSecret: "s".repeat(32),
      apiUrl: "https://api.github.com",
    });
    expect(github.appSlug).toBe("minipaas-test");
    expect(typeof github.client.getInstallation).toBe("function");
  });

  it("fails clearly on a missing file or a bad key, without the key's contents", () => {
    expect(() =>
      createGithubIntegration({
        appId: "1",
        appSlug: "x",
        privateKeyPath: join(dir, "missing.pem"),
        webhookSecret: "s".repeat(32),
        apiUrl: "https://api.github.com",
      }),
    ).toThrow(/GITHUB_APP_PRIVATE_KEY_PATH can't be read/);

    const bad = join(dir, "bad.pem");
    writeFileSync(
      bad,
      "-----BEGIN RSA PRIVATE KEY-----\nsupersecret\n-----END RSA PRIVATE KEY-----",
    );
    expect(() =>
      createGithubIntegration({
        appId: "1",
        appSlug: "x",
        privateKeyPath: bad,
        webhookSecret: "s".repeat(32),
        apiUrl: "https://api.github.com",
      }),
    ).toThrow(/not a readable RSA PEM/);
    expect(() =>
      createGithubIntegration({
        appId: "1",
        appSlug: "x",
        privateKeyPath: bad,
        webhookSecret: "s".repeat(32),
        apiUrl: "https://api.github.com",
      }),
    ).not.toThrow(/supersecret/);
  });
});
