import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "site",
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/setup.ts"],
    env: { VITE_CDN_BASE_URL: "https://cdn.example.test" },
    testTimeout: 20_000,
  },
});
