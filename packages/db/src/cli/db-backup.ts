import { homedir } from "node:os";
import { assertOutsideRepo, backupDir } from "../backup/backup-paths.js";
import { createBackup } from "../backup/backup.js";
import { REPO_ROOT, cliContext, runCli, userCwd } from "./cli-context.js";

/**
 * `pnpm db:backup`: a custom-format pg_dump of DATABASE_URL into BACKUP_DIR (default
 * ~/minipaas-backups). See docs/runbooks/backup-restore.md.
 */
await runCli(async () => {
  const { connection, pg } = cliContext();
  const dir = backupDir(process.env, homedir(), userCwd());
  assertOutsideRepo(dir, REPO_ROOT);
  const result = await createBackup(pg, connection, dir, new Date());
  const kib = Math.max(1, Math.round(result.bytes / 1024));
  console.log(
    `Backed up "${connection.database}" to ${result.file} (${kib} KiB, ${result.entries} entries).`,
  );
  console.log(
    "Secret values in it are encrypted: keep ENV_ENCRYPTION_KEYS safe separately, or they can't be read after a restore.",
  );
});
