import { mkdir, rename, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import type { PgConnection } from "../types/backup.types.js";
import { backupFileName } from "./backup-paths.js";
import type { Postgres } from "./postgres.js";

export interface BackupResult {
  file: string;
  bytes: number;
  entries: number;
}

/**
 * Dumps the database into `dir` (created mode 700, file mode 600). The dump is written under a
 * `.partial` name and only renamed once pg_dump succeeded and the file reads back.
 */
export async function createBackup(
  pg: Postgres,
  connection: PgConnection,
  dir: string,
  now: Date,
): Promise<BackupResult> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, backupFileName(connection.database, now));
  const partial = `${file}.partial`;
  try {
    await pg.dump(connection, partial);
    const entries = await pg.listEntries(connection, partial);
    await rename(partial, file);
    return { file, bytes: (await stat(file)).size, entries };
  } catch (err) {
    await unlink(partial).catch(() => undefined);
    throw err;
  }
}
