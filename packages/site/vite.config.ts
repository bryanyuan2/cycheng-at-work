import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { normalizeBase } from "./src/base-path.ts";
import { siteDataPlugin } from "./src/build/vite-plugin.ts";

const here = fileURLToPath(new URL(".", import.meta.url));

// Build-time configuration (see README.md):
//   VITE_BASE_PATH     site base path, default "/"; Vite base, router basename and 404.html follow it
//   VITE_CDN_BASE_URL  CloudFront origin for resized images, no trailing slash
//   SITE_DATA_DIR      data directory to publish, default the repo's data/
export default defineConfig({
  root: here,
  base: normalizeBase(process.env.VITE_BASE_PATH),
  plugins: [react(), tailwindcss(), siteDataPlugin({ dataDir: process.env.SITE_DATA_DIR ? resolve(process.env.SITE_DATA_DIR) : resolve(here, "../../data") })],
  build: { outDir: "dist", emptyOutDir: true },
  preview: { port: 4173, strictPort: true },
});
