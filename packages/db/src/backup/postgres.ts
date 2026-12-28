import type { PgConnection, PgToolsOptions } from "../types/backup.types.js";
import { pgToolCommand } from "./pg-tools.js";
import { runTool } from "./run-tool.js";

/** The Postgres steps a backup or restore takes, on one server. */
export function createPostgres(options: PgToolsOptions) {
  async function sql(connection: PgConnection, statement: string): Promise<string> {
    const tool = pgToolCommand(
      "psql",
      ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", statement],
      connection,
      options,
    );
    const result = await runTool(tool);
    if (result.code !== 0) throw new Error(`psql failed (exit ${result.code})`);
    return result.stdout.trim();
  }

  return {
    sql,

    /** Custom-format dump without owners or grants, so it restores under any role. */
    async dump(connection: PgConnection, file: string): Promise<void> {
      const tool = pgToolCommand(
        "pg_dump",
        ["--format=custom", "--no-owner", "--no-acl"],
        connection,
        options,
      );
      const result = await runTool(tool, { stdoutFile: file });
      if (result.code !== 0) throw new Error(`pg_dump failed (exit ${result.code})`);
    },

    /** Reads the file's table of contents: proves it's a complete, readable dump. */
    async listEntries(connection: PgConnection, file: string): Promise<number> {
      const tool = pgToolCommand("pg_restore", ["--list"], connection, options);
      const result = await runTool(tool, { stdinFile: file });
      if (result.code !== 0) {
        throw new Error("The file isn't a readable MiniPaaS backup (pg_restore --list failed)");
      }
      return result.stdout.split("\n").filter((line) => line && !line.startsWith(";")).length;
    },

    /** Restores into an existing, empty database, all or nothing. */
    async restore(connection: PgConnection, file: string): Promise<void> {
      const tool = pgToolCommand(
        "pg_restore",
        [
          "--no-owner",
          "--no-acl",
          "--exit-on-error",
          "--single-transaction",
          `--dbname=${connection.database}`,
        ],
        connection,
        options,
      );
      const result = await runTool(tool, { stdinFile: file });
      if (result.code !== 0) throw new Error(`pg_restore failed (exit ${result.code})`);
    },
  };
}

export type Postgres = ReturnType<typeof createPostgres>;
