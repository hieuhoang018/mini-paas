import { execFileSync } from "node:child_process";
import { testDatabaseUrl } from "./test-database-url.js";

/** Applies all migrations to the test database once before the suite. */
export default function setup(): void {
  execFileSync("prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: "inherit",
  });
}
