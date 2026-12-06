import type { ApiConfig } from "../types/config.types.js";
import { loadGithubConfig, loadRegistryUrl } from "./github-env.js";
import { isLoopbackHost } from "../utils/is-loopback-host.js";
import { parsePort } from "../utils/parse-port.js";

const DEFAULT_PORT = 3001;
const DEFAULT_APP_PUBLIC_PORT = 8080;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (copy .env.example to .env)");
  }

  // Listen on loopback by default; exposing the API is an explicit decision.
  const host = env.API_HOST ?? "127.0.0.1";

  // There is no real login yet: every request acts as a local admin. That is only
  // acceptable while the API is unreachable from other machines.
  if (!isLoopbackHost(host)) {
    throw new Error(
      `API_HOST=${host} would expose the API, but only local dev auth exists. Use 127.0.0.1.`,
    );
  }
  if (env.NODE_ENV === "production") {
    throw new Error("Local dev auth must not run with NODE_ENV=production");
  }

  return {
    host,
    port: parsePort(env.API_PORT, DEFAULT_PORT, "API_PORT"),
    logLevel: env.LOG_LEVEL ?? "info",
    databaseUrl,
    appDomain: env.APP_DOMAIN ?? "localhost",
    appPublicPort: parsePort(env.APP_PUBLIC_PORT, DEFAULT_APP_PUBLIC_PORT, "APP_PUBLIC_PORT"),
    devAdminEmail: env.DEV_ADMIN_EMAIL ?? "admin@localhost",
    kubeContext: env.KUBE_CONTEXT || "k3d-minipaas",
    github: loadGithubConfig(env),
    registryUrl: loadRegistryUrl(env),
  };
}
