import { defineConfig } from "@playwright/test";

// End-to-end tests live in e2e/ and are run by a dedicated job, not by `npm test`.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
});
