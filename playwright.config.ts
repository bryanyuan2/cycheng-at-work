import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

// End-to-end tests live in e2e/ and run with `npm run e2e`, not in CI.
// They use the installed Google Chrome; set PW_CHANNEL=chromium after `npx playwright install chromium`.
const SITE_PORT = 4173;
const SITE_BASE = "/gallery/";
const SITE_URL = `http://127.0.0.1:${SITE_PORT}${SITE_BASE}`;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  // Traces and screenshots of failures go to the git-ignored .cache/.
  outputDir: ".cache/playwright",
  // Site specs navigate relative to baseURL (for example `page.goto("photo/<id>")`); admin specs use their own URLs.
  use: { channel: process.env.PW_CHANNEL ?? "chrome", baseURL: SITE_URL },
  webServer: [
    {
      // The site preview: synthetic data (e2e/site/make-data.ts), a production build, then `vite preview`.
      command:
        "node e2e/site/make-data.ts e2e/site/.data && npm run build -w @gallery/site && npm run preview -w @gallery/site -- --host 127.0.0.1",
      url: SITE_URL,
      env: {
        SITE_DATA_DIR: resolve("e2e/site/.data"),
        SITE_STATS_DIR: resolve("e2e/site/.data/stats"),
        VITE_BASE_PATH: SITE_BASE,
        VITE_CDN_BASE_URL: `http://127.0.0.1:${SITE_PORT}/cdn`,
        // No service runs here; the view count spec answers these requests itself.
        VITE_COUNTER_URL: `http://127.0.0.1:${SITE_PORT}/counter`,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
