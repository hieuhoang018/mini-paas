/** Where a Postgres server is, as libpq environment variables (no secrets in arguments). */
export interface PgConnection {
  host: string;
  port: string;
  user: string;
  database: string;
  /** PGHOST, PGPORT, PGUSER, PGDATABASE, and PGPASSWORD / PGSSLMODE when set. */
  env: Record<string, string>;
}

export type PgTool = "pg_dump" | "pg_restore" | "psql";

/** `docker`: tools from a Postgres image matching the server; `host`: tools on PATH. */
export type PgToolsMode = "docker" | "host";

export interface PgToolsOptions {
  mode: PgToolsMode;
  image: string;
  /** `process.platform`: Linux reaches the host with `--network host`, others don't. */
  platform: NodeJS.Platform;
}

/** A process to spawn. `env` is added to the environment, never to the arguments. */
export interface ToolCommand {
  command: string;
  args: string[];
  env: Record<string, string>;
}
