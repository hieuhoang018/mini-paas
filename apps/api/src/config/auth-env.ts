import { isGithubLogin, parseGithubApiUrl, parseGithubWebUrl } from "@minipaas/github";
import type { AuthConfig } from "../types/config.types.js";
import { isLoopbackHost } from "../utils/is-loopback-host.js";

const DEFAULT_DASHBOARD_ORIGIN = "http://localhost:3000";
const GITHUB_MODE_VARIABLES = [
  "GITHUB_APP_CLIENT_ID",
  "GITHUB_APP_CLIENT_SECRET",
  "DASHBOARD_ORIGIN",
  "BOOTSTRAP_ADMIN_GITHUB_LOGIN",
] as const;

/** DASHBOARD_ORIGIN: an origin only; https unless the host is loopback. */
export function parseDashboardOrigin(raw: string | undefined): { origin: string; secure: boolean } {
  const value = raw?.trim() || DEFAULT_DASHBOARD_ORIGIN;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DASHBOARD_ORIGIN must be a URL such as https://minipaas.example.com");
  }
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  const secure = url.protocol === "https:";
  const loopbackHttp = url.protocol === "http:" && isLoopbackHost(host);
  if ((!secure && !loopbackHttp) || url.pathname !== "/" || url.search || url.username) {
    throw new Error(
      "DASHBOARD_ORIGIN must be an https origin (plain http only on localhost), without a path",
    );
  }
  return { origin: url.origin, secure };
}

/**
 * AUTH_MODE (ADR 0002): `dev` (default) makes every request the local admin and is fenced to
 * loopback outside production; `github` signs users in with the GitHub App and needs its
 * client id and secret, the dashboard origin, and the first admin's login. Errors name
 * variables, never their values.
 */
export function loadAuthConfig(env: NodeJS.ProcessEnv, host: string): AuthConfig {
  const mode = env.AUTH_MODE?.trim() || "dev";

  if (mode === "dev") {
    if (!isLoopbackHost(host)) {
      throw new Error(
        `API_HOST=${host} would expose the API with dev auth (every request is the admin). ` +
          "Use 127.0.0.1, or AUTH_MODE=github.",
      );
    }
    if (env.NODE_ENV === "production") {
      throw new Error("AUTH_MODE=dev must not run with NODE_ENV=production");
    }
    return {
      mode: "dev",
      devAdminEmail: env.DEV_ADMIN_EMAIL ?? "admin@localhost",
      dashboardOrigin: parseDashboardOrigin(env.DASHBOARD_ORIGIN).origin,
    };
  }

  if (mode !== "github") throw new Error("AUTH_MODE must be dev or github");

  const missing = GITHUB_MODE_VARIABLES.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`AUTH_MODE=github needs ${missing.join(", ")}`);
  }
  const bootstrap = env.BOOTSTRAP_ADMIN_GITHUB_LOGIN!.trim();
  if (!isGithubLogin(bootstrap)) {
    throw new Error("BOOTSTRAP_ADMIN_GITHUB_LOGIN must be a GitHub username");
  }
  const dashboard = parseDashboardOrigin(env.DASHBOARD_ORIGIN);
  return {
    mode: "github",
    dashboardOrigin: dashboard.origin,
    secureCookies: dashboard.secure,
    clientId: env.GITHUB_APP_CLIENT_ID!.trim(),
    clientSecret: env.GITHUB_APP_CLIENT_SECRET!.trim(),
    bootstrapAdminLogin: bootstrap.toLowerCase(),
    webUrl: parseGithubWebUrl(env.GITHUB_WEB_URL),
    apiUrl: parseGithubApiUrl(env.GITHUB_API_URL),
  };
}
