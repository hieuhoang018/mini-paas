import { readFileSync } from "node:fs";
import { createGithubAppClient } from "@minipaas/github";
import type { GithubAppConfig } from "../../types/config.types.js";
import type { GithubIntegration } from "../../types/github.types.js";
import { createInstallStateSigner } from "../../utils/install-state.js";

/**
 * Builds the GitHub integration from config, reading the App's private key from its file.
 * Throws (startup fails) when GitHub is configured but the key can't be read or parsed;
 * the message names the setting, never the key.
 */
export function createGithubIntegration(config: GithubAppConfig): GithubIntegration {
  let privateKeyPem: string;
  try {
    privateKeyPem = readFileSync(config.privateKeyPath, "utf8");
  } catch {
    throw new Error("GITHUB_APP_PRIVATE_KEY_PATH can't be read; check the path and permissions");
  }
  return {
    client: createGithubAppClient({ appId: config.appId, privateKeyPem, baseUrl: config.apiUrl }),
    appSlug: config.appSlug,
    states: createInstallStateSigner(),
    webhookSecret: config.webhookSecret,
  };
}
