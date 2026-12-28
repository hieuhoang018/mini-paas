import { parseKeyring } from "@minipaas/secrets";
import type { ApiConfig } from "../types/config.types.js";
import { loadAuthConfig } from "./auth-env.js";
import { loadGithubConfig, loadRegistryUrl } from "./github-env.js";
import { loadLimits } from "./limits-env.js";
import { parsePort } from "../utils/parse-port.js";

const DEFAULT_PORT = 3001;
const DEFAULT_APP_PUBLIC_PORT = 8080;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (copy .env.example to .env)");
  }

  // Listen on loopback by default; exposing the API is an explicit decision, and dev auth
  // refuses it (see auth-env.ts).
  const host = env.API_HOST ?? "127.0.0.1";

  return {
    host,
    port: parsePort(env.API_PORT, DEFAULT_PORT, "API_PORT"),
    logLevel: env.LOG_LEVEL ?? "info",
    databaseUrl,
    appDomain: env.APP_DOMAIN ?? "localhost",
    appPublicPort: parsePort(env.APP_PUBLIC_PORT, DEFAULT_APP_PUBLIC_PORT, "APP_PUBLIC_PORT"),
    auth: loadAuthConfig(env, host),
    kubeContext: env.KUBE_CONTEXT || "k3d-minipaas",
    github: loadGithubConfig(env),
    registryUrl: loadRegistryUrl(env),
    envKeyring: env.ENV_ENCRYPTION_KEYS?.trim() ? parseKeyring(env.ENV_ENCRYPTION_KEYS) : null,
    limits: loadLimits(env),
  };
}
