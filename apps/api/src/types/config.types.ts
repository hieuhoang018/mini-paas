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
}
