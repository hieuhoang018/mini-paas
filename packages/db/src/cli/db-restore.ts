import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parseRestoreArgs } from "../backup/restore-args.js";
import { restoreBackup } from "../backup/restore.js";
import { cliContext, runCli, userCwd } from "./cli-context.js";

/**
 * `pnpm db:restore <file> --into <new_db>` or `--replace --yes`. Checks the file first, never
 * deletes a database. See docs/runbooks/backup-restore.md.
 */
await runCli(async () => {
  const args = parseRestoreArgs(process.argv.slice(2));
  const file = resolve(userCwd(), args.file);
  if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`No such file: ${file}`);
  const { connection, pg } = cliContext();
  const entries = await pg.listEntries(connection, file);
  console.log(`Checked ${file}: ${entries} entries.`);
  const result = await restoreBackup(pg, connection, file, args.target, new Date());
  console.log(`Restored into "${result.database}".`);
  if (result.previous) {
    console.log(
      `The previous database is kept as "${result.previous}". Drop it once you're sure: ` +
        `DROP DATABASE ${result.previous};`,
    );
  }
  console.log(
    "If this code is newer than the backup, apply migrations: pnpm --filter @minipaas/db migrate:deploy",
  );
});
