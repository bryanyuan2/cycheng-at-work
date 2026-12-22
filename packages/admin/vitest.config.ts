import { defineConfig } from "vitest/config";

// W2 tests in test/ run in node; UI tests in ui/test/ opt into jsdom with a
// `// @vitest-environment jsdom` docblock on their first line.
export default defineConfig({
  test: {
    name: "admin",
    environment: "node",
    include: ["test/**/*.test.{ts,tsx}", "ui/test/**/*.test.{ts,tsx}"],
    setupFiles: ["./ui/test/setup.ts"],
  },
});
