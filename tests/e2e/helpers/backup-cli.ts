import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { E2E } from "./e2e-env.js";

const run = promisify(execFile);

/**
 * Runs the built `pnpm db:backup` / `pnpm db:restore` entry points against `databaseUrl`, with
 * an explicit environment (no .env, no dev database). Returns stdout.
 */
export async function runBackupCli(
  command: "db-backup" | "db-restore",
  args: string[],
  env: { databaseUrl: string; backupDir?: string },
): Promise<string> {
  const { stdout } = await run(
    process.execPath,
    [join(E2E.repoRoot, `packages/db/dist/cli/${command}.js`), ...args],
    {
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        DATABASE_URL: env.databaseUrl,
        ...(env.backupDir ? { BACKUP_DIR: env.backupDir } : {}),
      },
      timeout: 120_000,
    },
  );
  return stdout;
}

/** The same server as `url`, another database. */
export function withDatabaseName(url: string, database: string): string {
  const next = new URL(url);
  next.pathname = `/${database}`;
  return next.toString();
}
