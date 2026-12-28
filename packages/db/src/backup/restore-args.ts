import { isDatabaseName } from "./database-name.js";

export type RestoreTarget =
  { kind: "new"; database: string } | { kind: "replace"; confirmed: boolean };

export interface RestoreArgs {
  file: string;
  target: RestoreTarget;
}

export const RESTORE_USAGE =
  "Usage: pnpm db:restore <file> --into <new_database>\n" +
  "       pnpm db:restore <file> --replace --yes   (overwrites DATABASE_URL's database)";

/** `<file> --into <name>` or `<file> --replace [--yes]`; anything else is a usage error. */
export function parseRestoreArgs(argv: readonly string[]): RestoreArgs {
  const rest = argv.filter((a) => a !== "--");
  let file: string | undefined;
  let into: string | undefined;
  let replace = false;
  let yes = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--into") into = rest[++i];
    else if (arg === "--replace") replace = true;
    else if (arg === "--yes") yes = true;
    else if (arg.startsWith("-")) throw new Error(`Unknown option ${arg}\n${RESTORE_USAGE}`);
    else if (file === undefined) file = arg;
    else throw new Error(`Only one backup file at a time\n${RESTORE_USAGE}`);
  }
  if (!file) throw new Error(RESTORE_USAGE);
  if (replace === (into !== undefined))
    throw new Error(`Pick --into or --replace\n${RESTORE_USAGE}`);
  if (into !== undefined) {
    if (!isDatabaseName(into)) {
      throw new Error("--into needs a database name: lower case letters, digits, and _");
    }
    return { file, target: { kind: "new", database: into } };
  }
  return { file, target: { kind: "replace", confirmed: yes } };
}
