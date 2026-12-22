export interface ApiConfig {
  host: string;
  port: number;
  logLevel: string;
  databaseUrl: string;
  /** Apps get `<app-slug>.<appDomain>` hostnames. */
  appDomain: string;
  /** Port the ingress is reachable on, used to build app URLs (omitted when 80). */
  appPublicPort: number;
  /** Email of the local-only admin user used until real login exists. */
  devAdminEmail: string;
  /** kubectl context for read-only cluster access (logs). */
  kubeContext: string;
  /** The GitHub App, or null when GitHub isn't set up (GitHub endpoints answer 503). */
  github: GithubAppConfig | null;
  /** Registry that GitHub builds push to and the worker resolves digests from. */
  registryUrl: string;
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
