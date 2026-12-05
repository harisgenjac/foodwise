import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import { API_URL, APP_URL } from "./support/accounts.js";
import { assertE2eDatabase } from "./support/seed.js";

// .env.e2e: DATABASE_URL (a *_e2e_db database), JWT_SECRET, PORT=3100,
// CLIENT_ORIGIN=http://localhost:4173, TRUST_PROXY=0, DISABLE_RATE_LIMITS=true, and for the email
// test EMAIL_PROVIDER=smtp, SMTP_HOST=localhost, SMTP_PORT=1025, MAILPIT_URL=http://localhost:8025
// (Mailpit running). See the E2E tests section of docs/frontend.md.
// Resolved next to this file, not from the working directory: the VS Code extension loads the
// config from the workspace root.
const envFile = fileURLToPath(new URL(".env.e2e", import.meta.url));
loadEnv({ path: envFile, quiet: true });
if (!process.env.DATABASE_URL) {
  throw new Error(`${envFile} with DATABASE_URL is missing (see the E2E tests section of docs/frontend.md).`);
}
// Before the web servers start: the backend command runs the migrations on this database.
assertE2eDatabase(process.env.DATABASE_URL);

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [["html", { open: "never" }], ["github"]]
    : [["html", { open: "never" }], ["list"]],
  globalSetup: "./global-setup.ts",
  use: {
    baseURL: APP_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    timezoneId: "Europe/Sarajevo",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    // Safari on an iPhone (WebKit with the iPhone's user agent, touch and mobile viewport rules),
    // for the phone layout (whose spec sets its own viewport sizes) and the specs that check a
    // flow at phone width too.
    {
      name: "webkit-iphone",
      use: { ...devices["iPhone 13"] },
      testMatch: /(mobile-layout|product-image|order-image|store-page|search|profile-location|order-pause|cart-delivery|preparation|handover|delivery-flow)\.spec\.ts/,
      dependencies: ["setup"],
    },
  ],
  // Playwright starts these before globalSetup, so the backend migrates and writes the reference
  // data (the base seed) before it starts and globalSetup seeds afterwards. Both are built fresh every run on their own ports (dev uses
  // 3000/5173). The server gets the .env.e2e variables through process.env, which win over its .env.
  webServer: [
    {
      name: "backend",
      cwd: "../server",
      command: "npm run build && npx node-pg-migrate up && node dist/scripts/seedBase.js && node dist/server.js",
      // Its uploads and reports stay apart from the dev server's files (see server/src/services/storage.ts).
      env: { UPLOADS_DIR: "uploads-e2e", REPORTS_DIR: "reports-e2e" },
      // An unauthenticated 401 counts as up.
      url: `${API_URL}/api/cities`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      name: "frontend",
      cwd: "../client",
      command: "npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort",
      url: APP_URL,
      // VITE_DEV_TOOLS: the mock courier panel and tracking page (client/src/utils/devTools.ts).
      env: { VITE_API_URL: API_URL, VITE_DEV_TOOLS: "true" },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
