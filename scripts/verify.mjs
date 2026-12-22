// Runs every merge-gate check (the same ones CI runs) and prints a compact table.
// Full output is shown only for failing steps, trimmed to the last lines.
// Usage: node scripts/verify.mjs [--wave N | --task <task>] [--cwd DIR] [--fresh]
// On a task branch use --task (sibling tasks of the same wave are not merged yet); use --wave on main.
// A pass is remembered in .cache/verify-pass.json for the exact working tree (HEAD, changes and untracked
// files), so the pre-push hook and wave-check do not rerun it; --fresh ignores that record.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i > -1 ? args[i + 1] : undefined;
};
const wave = opt("--wave");
const task = opt("--task");
const cwd = opt("--cwd") ?? process.cwd();
const TAIL = 40;
const ANSI = /\x1b\[[0-9;]*m/g;

if (!existsSync(join(cwd, "node_modules"))) {
  console.error(`verify: no node_modules in ${cwd}; run npm ci first`);
  process.exit(1);
}

// The working tree's identity: HEAD, the diff against it, and the untracked files with their contents.
function treeKey(dir) {
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
  const head = git("rev-parse", "HEAD");
  if (head.status !== 0) return undefined;
  const h = createHash("sha256").update(head.stdout).update(git("diff", "HEAD", "--binary").stdout);
  for (const f of git("ls-files", "--others", "--exclude-standard", "-z").stdout.toString().split("\0").filter(Boolean)) {
    h.update(f).update("\0");
    try {
      h.update(readFileSync(join(dir, f)));
    } catch {
      h.update("unreadable");
    }
  }
  return h.digest("hex");
}
// A plain run is a subset of --task and --wave runs, so any recorded pass covers it.
const mode = wave ? `wave:${wave}` : task ? `task:${task}` : "plain";
const stampFile = join(cwd, ".cache/verify-pass.json");
const key = treeKey(cwd);
let stamp = { key: "", modes: [] };
try {
  stamp = JSON.parse(readFileSync(stampFile, "utf8"));
} catch {
  // no record yet
}
if (!args.includes("--fresh") && key && stamp.key === key && (mode === "plain" ? stamp.modes.length > 0 : stamp.modes.includes(mode))) {
  console.log(`verify: PASS (already passed for this exact working tree as ${mode === "plain" ? stamp.modes.join(", ") : mode}; --fresh reruns)`);
  process.exit(0);
}

const steps = [
  ["typecheck", "npx", ["tsc", "--noEmit"]],
  ["lint", "npx", ["eslint", ".", "--quiet"]],
  ["test", "npx", ["vitest", "run", "--reporter=dot"]],
  ["locales", "node", ["locales/check-keys.mjs"]],
  ["ac-coverage", "node", ["scripts/check-ac-coverage.mjs", ...(wave ? ["--wave", wave] : []), ...(task ? ["--task", task] : [])]],
];

function runSteps(list, dir) {
  return list.map(([name, cmd, argv]) => {
    const t0 = Date.now();
    const r = spawnSync(cmd, argv, { cwd: dir, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" } });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.replace(ANSI, "").trimEnd();
    return { name, ok: r.status === 0, secs: ((Date.now() - t0) / 1000).toFixed(1), out };
  });
}

function summaryLine(name, out) {
  if (name === "test") {
    const files = out.match(/Test Files\s+(.+)/)?.[1];
    const tests = out.match(/Tests\s+(.+)/)?.[1];
    return [files && `files ${files}`, tests && `tests ${tests}`].filter(Boolean).join("; ");
  }
  if (name === "ac-coverage") return out.split("\n").find((l) => l.startsWith("spec ACs")) ?? "";
  return "";
}

const results = runSteps(steps, cwd);
console.log("step         result  secs  note");
for (const r of results) {
  console.log(`${r.name.padEnd(12)} ${(r.ok ? "PASS" : "FAIL").padEnd(6)}  ${r.secs.padStart(4)}  ${summaryLine(r.name, r.out)}`);
}
for (const r of results.filter((x) => !x.ok)) {
  console.log(`\n--- ${r.name} (last ${TAIL} lines) ---`);
  console.log(r.out.split("\n").slice(-TAIL).join("\n"));
}
const passed = results.every((r) => r.ok);
// Record the pass only if nothing changed while the checks ran.
if (passed && key && treeKey(cwd) === key) {
  const modes = [...new Set([...(stamp.key === key ? stamp.modes : []), mode])].sort();
  mkdirSync(join(cwd, ".cache"), { recursive: true });
  writeFileSync(`${stampFile}.tmp`, `${JSON.stringify({ key, modes }, null, 2)}\n`);
  renameSync(`${stampFile}.tmp`, stampFile);
}
process.exitCode = passed ? 0 : 1;
