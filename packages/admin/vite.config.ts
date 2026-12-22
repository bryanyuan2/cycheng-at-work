import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const here = fileURLToPath(new URL(".", import.meta.url));

// Builds the admin UI into dist/; the start script (src/index.ts) serves it same-origin.
// VITE_CDN_BASE_URL (thumbnail fallback) is read from the repo-root .env, like the cli.
export default defineConfig({
  root: here,
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  plugins: [react(), tailwindcss()],
  // A local tool loaded from 127.0.0.1: one bundle is fine.
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 2048 },
});
