// Deterministic pre-review checks for one task branch, so the reviewer only does judgment work.
// Runs: verify (in the task worktree), scope check against the task file's "Editable directories",
// secret / absolute-path grep on added lines, and the PR's CI status. verify runs with --task <task>,
// so ACs of sibling tasks in the same wave are not required on this branch.
// Usage: node scripts/wave-check.mjs <task, e.g. w2-cli> [--skip-verify]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { editablePaths, isAllowed, section } from "./editable-dirs.mjs";

const args = process.argv.slice(2);
const task = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--wave");
// --wave is still accepted for old command lines; verify always uses --task now.
if (!task) {
  console.error("usage: node scripts/wave-check.mjs <task> [--skip-verify]");
  process.exit(2);
}
const branch = `task/${task}`;
const sh = (cmd, argv, cwd) => {
  const r = spawnSync(cmd, argv, { cwd, encoding: "utf8" });
  // stdout and stderr stay apart: tools such as gh print hints on stderr even on success,
  // so only `out` (stdout) is ever parsed; `all` (both streams) is for messages shown to people.
  const out = (r.stdout ?? "").trim();
  const err = (r.stderr ?? "").trim();
  return { ok: r.status === 0, out, err, all: [out, err].filter(Boolean).join("\n") };
};
const root = sh("git", ["rev-parse", "--show-toplevel"]).out;
const taskFile = readFileSync(`${root}/docs/tasks/${task}.md`, "utf8");
let failed = false;
const report = (title, ok, body = "") => {
  if (!ok) failed = true;
  console.log(`\n## ${title}: ${ok ? "PASS" : "FAIL"}${body ? `\n${body}` : ""}`);
};

// 1. Scope: changed paths must sit under the task file's allowed directories.
// Backticked paths plus test directories named in "(... tests in packages/x/test/)" notes.
const allowed = editablePaths(section(taskFile, "Editable directories"));
// package-lock.json is not allowed: a wave's dependencies are installed in a pre-wave PR (/wave-analyze).
allowed.push(`docs/tasks/${task}.md`);
const base = sh("git", ["merge-base", "origin/main", branch], root).out || "main";
const changed = sh("git", ["diff", "--name-only", `${base}...${branch}`], root).out.split("\n").filter(Boolean);
const outside = changed.filter((p) => !isAllowed(p, allowed));
report(
  `scope (${changed.length} files changed)`,
  outside.length === 0,
  outside.length ? `outside Editable directories (needs judgment):\n${outside.map((p) => `  - ${p}`).join("\n")}` : "",
);

// 2. Secrets and absolute local paths in added lines.
const diff = sh("git", ["diff", "-U0", `${base}...${branch}`], root).out;
const patterns = [/\/Users\/[^\s"'`]+/, /\/home\/[^\s"'`]+/, /AKIA[0-9A-Z]{16}/, /aws_secret_access_key/i, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
let file = "";
const hits = [];
for (const line of diff.split("\n")) {
  if (line.startsWith("+++ b/")) file = line.slice(6);
  else if (file !== "scripts/wave-check.mjs" && line.startsWith("+") && !line.startsWith("+++") && patterns.some((p) => p.test(line))) hits.push(`  - ${file}: ${line.slice(1, 120)}`);
}
report("secrets and absolute paths", hits.length === 0, hits.join("\n"));

// 3. CI status of the PR, which must be built from the branch's current tip.
const tip = sh("git", ["rev-parse", branch], root).out;
const pr = sh("gh", ["pr", "view", branch, "--json", "number,state,headRefOid,statusCheckRollup"], root);
let ciOk = false;
let ciBody = (pr.err || pr.out).split("\n")[0];
if (pr.ok) {
  const info = JSON.parse(pr.out);
  const ci = info.statusCheckRollup.find((c) => c.name === "ci");
  const stale = info.headRefOid !== tip;
  ciOk = !stale && ci?.conclusion === "SUCCESS";
  ciBody = `PR #${info.number} (${info.state}), ci: ${ci ? (ci.conclusion || ci.status) : "missing"}${stale ? ", PR head is not the local branch tip (push first)" : ""}`;
}
report("CI", ciOk, ciBody);

// 4. verify in the task worktree.
if (!args.includes("--skip-verify")) {
  const wt = sh("git", ["worktree", "list", "--porcelain"], root).out.split("\n\n")
    .find((b) => b.includes(`branch refs/heads/${branch}`))?.match(/^worktree (.+)$/m)?.[1];
  if (!wt) report("verify", false, `no worktree checked out on ${branch}`);
  else {
    const v = sh("node", [`${root}/scripts/verify.mjs`, "--task", task, "--cwd", wt], wt);
    report("verify", v.ok, v.all);
  }
}
console.log(`\nwave-check ${task}: ${failed ? "FAIL" : "PASS"}`);
process.exitCode = failed ? 1 : 0;
