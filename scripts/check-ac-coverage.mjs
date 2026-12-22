// Checks that every AC in docs/spec/fr-*.md is owned by at least one task file,
// and that task files only reference ACs that exist in the spec.
// Usage: node scripts/check-ac-coverage.mjs [--wave N | --task <task>]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isTaskName, parseWave, waveOfTask } from "./wave-number.mjs";

const specDir = "docs/spec";
const taskDir = "docs/tasks";

const specAcs = new Set();
for (const f of readdirSync(specDir).filter((n) => /^fr-.*\.md$/.test(n))) {
  const text = readFileSync(join(specDir, f), "utf8");
  for (const m of text.matchAll(/^- (AC-\d+\.\d+)/gm)) specAcs.add(m[1]);
}

function acsInLine(line) {
  const out = new Set();
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)/g)) out.add(`AC-${m[1]}.${m[2]}`);
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)\s+to\s+(?:AC-)?(?:(\d+)\.)?(\d+)/g)) {
    for (let i = Number(m[2]); i <= Number(m[4]); i++) out.add(`AC-${m[1]}.${i}`);
  }
  const first = line.match(/AC-(\d+)\./);
  if (first) {
    // bare "8.2, 8.3" style numbers that share the chapter of the first AC on the line
    for (const m of line.matchAll(/(?<![\w.])(\d+)\.(\d+)(?![\d.])/g)) {
      if (m[1] === first[1]) out.add(`AC-${m[1]}.${m[2]}`);
    }
  }
  return out;
}

const owners = new Map();
const phantom = [];
for (const f of readdirSync(taskDir).filter((n) => /^w\d.*\.md$/.test(n))) {
  const text = readFileSync(join(taskDir, f), "utf8");
  const start = text.indexOf("## Done criteria");
  if (start < 0) continue;
  const end = text.indexOf("## Out of scope");
  const body = text.slice(start, end > start ? end : undefined);
  for (const line of body.split("\n")) {
    for (const ac of acsInLine(line)) {
      if (!specAcs.has(ac)) phantom.push(`${f}: ${ac}`);
      else owners.set(ac, [...new Set([...(owners.get(ac) ?? []), f])]);
    }
  }
}

const missing = [...specAcs].filter((a) => !owners.has(a)).sort();
const multi = [...owners].filter(([, v]) => v.length > 1).map(([k, v]) => `${k}: ${v.join(", ")}`);
console.log(`spec ACs: ${specAcs.size}, covered: ${owners.size}`);
console.log("missing:", missing.length ? missing.join(", ") : "none");
console.log("not in spec:", phantom.length ? phantom.join("; ") : "none");
console.log("multiple owners (check they are intentional splits):\n  " + (multi.join("\n  ") || "none"));
process.exitCode = missing.length || phantom.length ? 1 : 0;

// --- Optional test check, for every `auto` AC in docs/tasks/ac-status.md that is due:
//   --wave N       due when all its owner tasks are in waves <= N (use on main, after a wave merged)
//   --task <task>  due when every owner is <task> itself or a task of an earlier wave
//                  (use on a task branch: ACs of sibling tasks in the same wave are not due yet)
// A due AC needs at least one test file (*.test.* or *.spec.*) that mentions its id.
const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const waveOpt = argValue("--wave");
const taskOpt = argValue("--task");
if (waveOpt !== undefined && taskOpt !== undefined) {
  console.error("use either --wave or --task, not both");
  process.exit(2);
}
if (waveOpt !== undefined || taskOpt !== undefined) {
  const waveOf = waveOfTask;
  let isDue;
  let label;
  if (taskOpt !== undefined) {
    if (!isTaskName(taskOpt)) {
      console.error(`not a task name: ${taskOpt}`);
      process.exit(2);
    }
    const taskWave = waveOf(taskOpt);
    isDue = (ownerTasks) => ownerTasks.every((t) => t === taskOpt || waveOf(t) < taskWave);
    label = `task ${taskOpt}`;
  } else {
    const maxWave = parseWave(waveOpt);
    if (Number.isNaN(maxWave)) {
      console.error(`not a wave number: ${waveOpt}`);
      process.exit(2);
    }
    isDue = (ownerTasks) => Math.max(...ownerTasks.map(waveOf)) <= maxWave;
    label = `wave ${maxWave}`;
  }
  const { readdirSync: ls, statSync } = await import("node:fs");
  const testFiles = [];
  const walk = (dir) => {
    for (const name of ls(dir)) {
      if (["node_modules", ".git", "dist", "coverage"].includes(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(test|spec)\.(ts|tsx|mjs|js)$/.test(name)) testFiles.push(p);
    }
  };
  walk(".");
  const mentioned = new Set();
  for (const f of testFiles) {
    for (const m of readFileSync(f, "utf8").matchAll(/AC-(\d+)\.(\d+)/g)) mentioned.add(`AC-${m[1]}.${m[2]}`);
  }
  const status = readFileSync(join(taskDir, "ac-status.md"), "utf8");
  const noTest = [];
  for (const m of status.matchAll(/^\| (AC-\d+\.\d+) \| .* \| (auto|manual|real-aws) \| (.*) \| \S+ \|$/gm)) {
    if (m[2] !== "auto") continue;
    const ownerTasks = m[3].split(/,\s*/).map((t) => t.trim());
    if (isDue(ownerTasks) && !mentioned.has(m[1])) noTest.push(m[1]);
  }
  console.log(`test files: ${testFiles.length}, auto ACs due by ${label} without a test: ${noTest.length ? noTest.join(", ") : "none"}`);
  if (noTest.length) process.exitCode = 1;
}
