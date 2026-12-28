import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Unit tests only; the database tests run with vitest.integration.config.ts.
    include: ["test/backup/**/*.test.ts"],
  },
});
