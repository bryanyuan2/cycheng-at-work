// `npm run demo:admin`: the admin tool on synthetic data with placeholder thumbnails (FR-8).
// The UI is built in development mode (so import.meta.env.DEV is true) into .cache/demo/admin/dist;
// packages/admin/dist and the repo's data/ are never touched.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { build } from "vite";
import { DEMO_ADMIN_CACHE_DIR, DEMO_ADMIN_DATA_DIR, DEMO_ADMIN_DIST, PLACEHOLDER_ENV, REPO_ROOT, assertDemoDir, writeDemoData } from "./data.ts";

const dataDir = await writeDemoData(DEMO_ADMIN_DATA_DIR);
const cacheDir = assertDemoDir(DEMO_ADMIN_CACHE_DIR);
const distDir = assertDemoDir(DEMO_ADMIN_DIST);
console.log(`demo:admin: sample data in ${dataDir}`);

process.env[PLACEHOLDER_ENV] = "1";
process.env.NODE_ENV = "development";
await build({
  configFile: join(REPO_ROOT, "packages/admin/vite.config.ts"),
  mode: "development",
  logLevel: "warn",
  build: { outDir: distDir, emptyOutDir: true },
});

const child = spawn(
  process.execPath,
  [join(REPO_ROOT, "packages/admin/src/index.ts"), "--data-dir", dataDir, "--cache-dir", cacheDir, "--dist-dir", distDir, ...process.argv.slice(2)],
  { cwd: REPO_ROOT, stdio: "inherit" },
);
child.on("exit", (code) => process.exit(code ?? 0));
