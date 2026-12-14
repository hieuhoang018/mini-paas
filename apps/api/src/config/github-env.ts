import type { GithubAppConfig } from "../types/config.types.js";

const VARIABLES = [
  "GITHUB_APP_ID",
  "GITHUB_APP_SLUG",
  "GITHUB_APP_PRIVATE_KEY_PATH",
  "GITHUB_WEBHOOK_SECRET",
] as const;
/** GitHub accepts any secret; a short one is easy to guess, so require a real one. */
const MIN_WEBHOOK_SECRET_LENGTH = 20;
const DEFAULT_REGISTRY_URL = "https://ghcr.io";

/**
 * GitHub is optional: with none of the variables set, it's off. Setting only some is a
 * mistake worth failing on. Errors name variables, never their values.
 */
export function loadGithubConfig(env: NodeJS.ProcessEnv): GithubAppConfig | null {
  const set = VARIABLES.filter((name) => env[name]?.trim());
  if (set.length === 0) return null;
  if (set.length < VARIABLES.length) {
    const missing = VARIABLES.filter((name) => !set.includes(name));
    throw new Error(`GitHub App config is incomplete: set ${missing.join(", ")} (or none of them)`);
  }
  const appSlug = env.GITHUB_APP_SLUG!.trim();
  if (!/^[a-z0-9][a-z0-9-]*$/.test(appSlug)) {
    throw new Error("GITHUB_APP_SLUG must be the App's URL name, e.g. minipaas-local");
  }
  const webhookSecret = env.GITHUB_WEBHOOK_SECRET!.trim();
  if (webhookSecret.length < MIN_WEBHOOK_SECRET_LENGTH) {
    throw new Error(
      `GITHUB_WEBHOOK_SECRET must be at least ${MIN_WEBHOOK_SECRET_LENGTH} characters (e.g. openssl rand -hex 32)`,
    );
  }
  return {
    appId: env.GITHUB_APP_ID!.trim(),
    appSlug,
    privateKeyPath: env.GITHUB_APP_PRIVATE_KEY_PATH!.trim(),
    webhookSecret,
  };
}

/** An http(s) URL without a path, e.g. https://ghcr.io or http://127.0.0.1:5000. */
export function loadRegistryUrl(env: NodeJS.ProcessEnv): string {
  const raw = env.REGISTRY_URL?.trim() || DEFAULT_REGISTRY_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("REGISTRY_URL must be a URL such as https://ghcr.io");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search) {
    throw new Error("REGISTRY_URL must be an http(s) origin such as https://ghcr.io");
  }
  return url.origin;
}
