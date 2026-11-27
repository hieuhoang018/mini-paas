import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { testDatabaseUrl } from "./test-database-url.js";

/** Runs `prisma migrate deploy` against the test database. Works from any package. */
export function migrateTestDatabase(): void {
  const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: packageRoot,
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: "inherit",
  });
}
