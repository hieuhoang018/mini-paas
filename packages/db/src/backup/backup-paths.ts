import { isAbsolute, join, relative, resolve } from "node:path";
import { BACKUP_FILE_EXTENSION, DEFAULT_BACKUP_DIR_NAME } from "./backup.constants.js";

/** BACKUP_DIR, else ~/minipaas-backups; relative paths resolve from where the command ran. */
export function backupDir(env: NodeJS.ProcessEnv, home: string, cwd: string): string {
  const configured = env.BACKUP_DIR?.trim();
  return configured ? resolve(cwd, configured) : join(home, DEFAULT_BACKUP_DIR_NAME);
}

/** Backups hold user data and encrypted secrets: never inside the repository. */
export function assertOutsideRepo(dir: string, repoRoot: string): void {
  const rel = relative(resolve(repoRoot), resolve(dir));
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) {
    throw new Error(
      "The backup folder is inside the repository, where it could be committed. " +
        "Set BACKUP_DIR to a folder outside it (default ~/minipaas-backups).",
    );
  }
}

/** "minipaas-20261228T120501Z.dump": sorts by time, UTC, safe on every filesystem. */
export function backupFileName(database: string, now: Date): string {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  return `${database}-${stamp}${BACKUP_FILE_EXTENSION}`;
}
