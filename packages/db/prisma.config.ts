import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Load the repo-root .env (pnpm runs this from packages/db). Real env vars win.
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export default defineConfig({
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations" },
  // Optional so `prisma generate` works without a database; migrate commands fail clearly.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
