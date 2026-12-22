// `npm run demo`: the site's dev server on synthetic data with placeholder images (FR-8).
// Data goes to .cache/demo/site/data (separate from demo:admin); the site's Vite config reads it through SITE_DATA_DIR.
import { spawn } from "node:child_process";
import { DEMO_SITE_DATA_DIR, PLACEHOLDER_ENV, REPO_ROOT, writeDemoData } from "./data.ts";

const dataDir = await writeDemoData(DEMO_SITE_DATA_DIR);
console.log(`demo: sample data in ${dataDir}`);
const child = spawn("npm", ["run", "dev", "-w", "@gallery/site", "--", ...process.argv.slice(2)], {
  cwd: REPO_ROOT,
  stdio: "inherit",
  env: { ...process.env, SITE_DATA_DIR: dataDir, [PLACEHOLDER_ENV]: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
