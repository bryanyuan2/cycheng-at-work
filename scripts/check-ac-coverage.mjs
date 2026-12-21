// Checks that every AC in docs/spec/fr-*.md is owned by at least one task file,
// and that task files only reference ACs that exist in the spec.
// Usage: node scripts/check-ac-coverage.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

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
    for (const m of line.matchAll(/(?<![\d.])(\d+)\.(\d+)(?![\d.])/g)) {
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

// --- Optional test check: node scripts/check-ac-coverage.mjs --wave N
// For every `auto` AC in docs/tasks/ac-status.md whose owner tasks are all in waves <= N,
// require at least one test file (*.test.* or *.spec.*) that mentions the AC id.
const waveArg = process.argv.indexOf("--wave");
if (waveArg > -1) {
  const maxWave = Number(process.argv[waveArg + 1]);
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
    const waves = m[3].split(/,\s*/).map((t) => Number(t.match(/^w(\d)/)?.[1] ?? 99));
    if (Math.max(...waves) <= maxWave && !mentioned.has(m[1])) noTest.push(m[1]);
  }
  console.log(`test files: ${testFiles.length}, auto ACs due by wave ${maxWave} without a test: ${noTest.length ? noTest.join(", ") : "none"}`);
  if (noTest.length) process.exitCode = 1;
}
