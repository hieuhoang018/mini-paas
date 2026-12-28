import type { PgConnection } from "../types/backup.types.js";

/**
 * Splits a postgresql:// URL into libpq variables, so the password goes to the tools through
 * the environment rather than the command line (where `ps` would show it). Errors never
 * include the URL.
 */
export function pgConnectionFromUrl(raw: string): PgConnection {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("DATABASE_URL must start with postgresql://");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database || !url.hostname || !url.username) {
    throw new Error("DATABASE_URL needs a user, a host, and a database name");
  }
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  const port = url.port || "5432";
  const user = decodeURIComponent(url.username);
  const env: Record<string, string> = {
    PGHOST: host,
    PGPORT: port,
    PGUSER: user,
    PGDATABASE: database,
  };
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  const sslmode = url.searchParams.get("sslmode");
  if (sslmode) env.PGSSLMODE = sslmode;
  return { host, port, user, database, env };
}

/** The same server, another database (for restores into a scratch database). */
export function withDatabase(connection: PgConnection, database: string): PgConnection {
  return { ...connection, database, env: { ...connection.env, PGDATABASE: database } };
}
