import type { PgToolsOptions } from "../types/backup.types.js";
import { DEFAULT_PG_TOOLS_IMAGE } from "./backup.constants.js";

/** PG_TOOLS=host uses pg_dump/psql from PATH (must be at least the server's version). */
export function pgToolsOptions(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): PgToolsOptions {
  const mode = env.PG_TOOLS?.trim() || "docker";
  if (mode !== "docker" && mode !== "host") throw new Error("PG_TOOLS must be docker or host");
  return { mode, image: env.PG_TOOLS_IMAGE?.trim() || DEFAULT_PG_TOOLS_IMAGE, platform };
}
