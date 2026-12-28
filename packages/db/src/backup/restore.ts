import type { PgConnection } from "../types/backup.types.js";
import { databaseStamp } from "./backup-stamp.js";
import { withDatabase } from "./pg-connection.js";
import { quoteIdentifier } from "./database-name.js";
import type { Postgres } from "./postgres.js";
import type { RestoreTarget } from "./restore-args.js";

/** Where the server's maintenance connection goes while databases are renamed. */
const MAINTENANCE_DATABASE = "postgres";

export interface RestoreResult {
  database: string;
  /** Replace only: the previous database, kept under this name. */
  previous: string | null;
}

/**
 * Restores a checked backup. `new` creates the database and restores into it (dropping it
 * again if the restore fails). `replace` never touches the live database until a full restore
 * into a side database worked; then it swaps names, keeping the old one. Nothing is deleted.
 */
export async function restoreBackup(
  pg: Postgres,
  source: PgConnection,
  file: string,
  target: RestoreTarget,
  now: Date,
): Promise<RestoreResult> {
  if (target.kind === "new") {
    if (target.database === source.database) {
      throw new Error(`--into must name a new database, not ${source.database} itself`);
    }
    await createAndRestore(pg, source, target.database, file);
    return { database: target.database, previous: null };
  }

  if (!target.confirmed) {
    throw new Error(
      `--replace overwrites the database "${source.database}". Stop the API and worker, then add --yes.`,
    );
  }
  const others = Number(
    await pg.sql(
      source,
      "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()",
    ),
  );
  if (others > 0) {
    throw new Error(
      `${others} other connection(s) use "${source.database}". Stop the API and worker first.`,
    );
  }
  const stamp = databaseStamp(now);
  const staged = `${source.database}_restore_${stamp}`.slice(0, 63);
  const previous = `${source.database}_before_${stamp}`.slice(0, 63);
  await createAndRestore(pg, source, staged, file);
  await pg.sql(
    withDatabase(source, MAINTENANCE_DATABASE),
    `ALTER DATABASE ${quoteIdentifier(source.database)} RENAME TO ${quoteIdentifier(previous)}; ` +
      `ALTER DATABASE ${quoteIdentifier(staged)} RENAME TO ${quoteIdentifier(source.database)};`,
  );
  return { database: source.database, previous };
}

async function createAndRestore(
  pg: Postgres,
  source: PgConnection,
  database: string,
  file: string,
): Promise<void> {
  const exists = await pg.sql(
    source,
    `SELECT count(*) FROM pg_database WHERE datname = '${database}'`,
  );
  if (exists !== "0") throw new Error(`The database "${database}" already exists`);
  await pg.sql(source, `CREATE DATABASE ${quoteIdentifier(database)}`);
  try {
    await pg.restore(withDatabase(source, database), file);
  } catch (err) {
    await pg
      .sql(source, `DROP DATABASE IF EXISTS ${quoteIdentifier(database)}`)
      .catch(() => undefined);
    throw err;
  }
}
