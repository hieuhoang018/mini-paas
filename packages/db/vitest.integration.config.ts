import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export default defineConfig({
  test: {
    include: ["test/integration/**/*.test.ts"],
    globalSetup: ["test/helpers/global-setup.ts"],
    // Tests share one database; run files one after another.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
