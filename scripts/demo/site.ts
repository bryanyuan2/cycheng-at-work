// `npm run demo`: the site's dev server on synthetic data with placeholder images (FR-8).
// Data goes to .cache/demo/site/data (separate from demo:admin); the site's Vite config reads it through SITE_DATA_DIR.
// `npm run demo -- --from-admin` serves the admin demo's data instead (.cache/demo/admin/data), so edits
// saved in `npm run demo:admin` show up after a page reload; that data is created if it is missing, never reset.
import { spawn } from "node:child_process";
import { DEMO_ADMIN_DATA_DIR, DEMO_SITE_DATA_DIR, PLACEHOLDER_ENV, REPO_ROOT, ensureDemoData, writeDemoData } from "./data.ts";

const FROM_ADMIN_FLAG = "--from-admin";
const args = process.argv.slice(2);
const useAdminData = args.includes(FROM_ADMIN_FLAG);
const dataDir = useAdminData ? await ensureDemoData(DEMO_ADMIN_DATA_DIR) : await writeDemoData(DEMO_SITE_DATA_DIR);
console.log(useAdminData ? `demo: the admin demo's data in ${dataDir}` : `demo: sample data in ${dataDir}`);
const child = spawn("npm", ["run", "dev", "-w", "@gallery/site", "--", ...args.filter((a) => a !== FROM_ADMIN_FLAG)], {
  cwd: REPO_ROOT,
  stdio: "inherit",
  env: { ...process.env, SITE_DATA_DIR: dataDir, [PLACEHOLDER_ENV]: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
