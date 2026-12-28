import { fileURLToPath } from "node:url";
import { pgConnectionFromUrl } from "../backup/pg-connection.js";
import { pgToolsOptions } from "../backup/pg-tools-options.js";
import { createPostgres } from "../backup/postgres.js";

/** The repository root, from src/cli or dist/cli. */
export const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

/** pnpm runs scripts inside the package; INIT_CWD is where the user typed the command. */
export const userCwd = () => process.env.INIT_CWD ?? process.cwd();

export function cliContext() {
  const url = process.env.DATABASE_URL;
  if (!url?.trim()) throw new Error("DATABASE_URL is not set (see .env.example)");
  const connection = pgConnectionFromUrl(url);
  return { connection, pg: createPostgres(pgToolsOptions(process.env, process.platform)) };
}

/** Prints the message only: errors here never carry secrets, and stacks don't help. */
export async function runCli(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (err) {
    console.error(`error: ${(err as Error).message}`);
    process.exitCode = 1;
  }
}
