import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export default defineConfig({
  test: {
    include: ["specs/**/*.e2e.test.ts"],
    globalSetup: ["helpers/global-setup.ts"],
    fileParallelism: false,
    // Rollouts and image pulls take real time.
    testTimeout: 240_000,
    hookTimeout: 60_000,
  },
});
