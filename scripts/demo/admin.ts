// `npm run demo:admin`: the admin tool on synthetic data with placeholder thumbnails (FR-8).
// The UI is built in development mode (so import.meta.env.DEV is true) into .cache/demo/admin/dist;
// packages/admin/dist and the repo's data/ are never touched.
// Saved edits are kept across restarts (`npm run demo -- --from-admin` shows them on the site);
// `npm run demo:admin -- --reset` starts again from fresh sample data.
// It listens on port 4080 unless `--port <n>` is given.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { build } from "vite";
import { DEMO_ADMIN_CACHE_DIR, DEMO_ADMIN_DATA_DIR, DEMO_ADMIN_DIST, PLACEHOLDER_ENV, REPO_ROOT, assertDemoDir, ensureDemoData } from "./data.ts";

const RESET_FLAG = "--reset";
const DEFAULT_PORT = "4080";
const args = process.argv.slice(2);
if (!args.includes("--port")) args.push("--port", DEFAULT_PORT);
const dataDir = await ensureDemoData(DEMO_ADMIN_DATA_DIR, { reset: args.includes(RESET_FLAG) });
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
  [join(REPO_ROOT, "packages/admin/src/index.ts"), "--data-dir", dataDir, "--cache-dir", cacheDir, "--dist-dir", distDir, ...args.filter((a) => a !== RESET_FLAG)],
  { cwd: REPO_ROOT, stdio: "inherit" },
);
child.on("exit", (code) => process.exit(code ?? 0));
