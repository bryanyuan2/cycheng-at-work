import { defineConfig } from "vitest/config";

// One run covers every workspace: new packages under packages/ are picked up automatically.
export default defineConfig({
  test: {
    projects: ["packages/*", "locales"],
    // Off by default so `npm test` and `npm run verify` stay fast; CI turns it on
    // with --coverage.enabled for the PR test report.
    coverage: {
      enabled: false,
      provider: "v8",
      include: [
        "packages/*/src/**/*.{ts,tsx}",
        "packages/admin/{core,server,ui}/**/*.{ts,tsx}",
      ],
      exclude: ["**/test/**", "**/*.test.{ts,tsx}", "**/*.d.ts"],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "coverage",
      reportOnFailure: true,
    },
  },
});
