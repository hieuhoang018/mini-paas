import type { Keyring } from "@minipaas/secrets";
import type { PlatformLimits } from "./limits.types.js";

export interface ApiConfig {
  host: string;
  port: number;
  logLevel: string;
  databaseUrl: string;
  /** Apps get `<app-slug>.<appDomain>` hostnames. */
  appDomain: string;
  /** Port the ingress is reachable on, used to build app URLs (omitted when 80). */
  appPublicPort: number;
  /** How requests are authenticated (AUTH_MODE). */
  auth: AuthConfig;
  /** kubectl context for read-only cluster access (logs). */
  kubeContext: string;
  /** The GitHub App, or null when GitHub isn't set up (GitHub endpoints answer 503). */
  github: GithubAppConfig | null;
  /** Registry that GitHub builds push to and the worker resolves digests from. */
  registryUrl: string;
  /** Encrypts secret variables (ENV_ENCRYPTION_KEYS). Null: the env endpoints answer 503. */
  envKeyring: Keyring | null;
  /** Projects per user, apps per project, and the project quota (ADR 0004). */
  limits: PlatformLimits;
}

export interface GithubAppConfig {
  appId: string;
  /** The App's URL name, as in https://github.com/apps/<slug>. */
  appSlug: string;
  /** Path to the App's private key PEM. The key itself never goes in env or config. */
  privateKeyPath: string;
  /** Shared secret GitHub signs webhook bodies with. Never logged. */
  webhookSecret: string;
  /** GitHub REST API origin (GITHUB_API_URL, default https://api.github.com; tests use a fake). */
  apiUrl: string;
}

/** AUTH_MODE=dev: every request is the local admin (loopback only, never production). */
export interface DevAuthConfig {
  mode: "dev";
  /** Email of the local-only admin user. */
  devAdminEmail: string;
  /** Browsers on other loopback origins are allowed too; only foreign sites are refused. */
  dashboardOrigin: string;
}

/** AUTH_MODE=github: sign-in with the GitHub App's user authorization (ADR 0002). */
export interface GithubAuthConfig {
  mode: "github";
  /** The only browser-facing origin: callback URL base, redirects, and the Origin check. */
  dashboardOrigin: string;
  /** Cookies get `Secure` unless the dashboard is plain http on loopback. */
  secureCookies: boolean;
  clientId: string;
  /** Never logged. */
  clientSecret: string;
  /** Lowercase. Becomes the first admin, only while no active admin exists. */
  bootstrapAdminLogin: string;
  /** GITHUB_WEB_URL (default https://github.com; tests use a fake). */
  webUrl: string;
  apiUrl: string;
}

export type AuthConfig = DevAuthConfig | GithubAuthConfig;
