import { defineConfig } from "vitest/config";

// Tests run in the business time zone (APP_TIMEZONE, which the database session uses too), locally
// as in CI, so anything still reading the process time zone agrees with CURRENT_DATE. Set before
// the workers start, so they inherit it.
process.env.TZ = "Europe/Sarajevo";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Test uploads and reports stay apart from the dev server's files (see src/services/storage.ts).
    env: { UPLOADS_DIR: "uploads-test", REPORTS_DIR: "reports-test", TZ: "Europe/Sarajevo" },
    // All suites share one real test database, so files run one at a time.
    fileParallelism: false,
  },
});
