// Runs every merge-gate check (the same ones CI runs) and prints a compact table.
// Full output is shown only for failing steps, trimmed to the last lines.
// Usage: node scripts/verify.mjs [--wave N | --task <task>] [--cwd DIR]
// On a task branch use --task (sibling tasks of the same wave are not merged yet); use --wave on main.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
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
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
