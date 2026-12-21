import { defineConfig } from "vitest/config";

// One run covers every workspace: new packages under packages/ are picked up automatically.
export default defineConfig({
  test: {
    projects: ["packages/*", "locales"],
    passWithNoTests: true,
  },
});
