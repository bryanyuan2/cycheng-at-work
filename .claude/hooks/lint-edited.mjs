// PostToolUse hook: lint only the file Claude just edited.
// Silent on success; on lint errors prints them to stderr and exits 2 so Claude sees them.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;
let file;
try {
  const data = JSON.parse(input);
  file = data.tool_input?.file_path ?? data.tool_response?.filePath;
} catch {
  process.exit(0);
}
if (!file || !/\.(ts|tsx|js|mjs)$/.test(file) || !existsSync(file)) process.exit(0);

// Use the repo (or worktree) that contains the file, so task worktrees lint with their own config.
const top = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: dirname(file), encoding: "utf8" });
const root = top.stdout?.trim();
if (top.status !== 0 || !root || !existsSync(join(root, "node_modules", ".bin", "eslint"))) process.exit(0);

const r = spawnSync(join(root, "node_modules", ".bin", "eslint"), ["--quiet", "--no-warn-ignored", relative(root, file)], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
});
if (r.status === 0) process.exit(0);
process.stderr.write(`eslint failed for ${relative(root, file)}:\n${(r.stdout + r.stderr).trim()}\n`);
process.exit(2);
