// Mechanical pre-wave consistency checks, run before /wave-run N.
// Usage: node scripts/wave-analyze.mjs <N> [--root DIR]
//
// FAIL (exit 1):
//   - no task file declares "> Wave: N"
//   - a task file lacks a required section, or lists a file to read that does not exist
//   - a Done criteria AC is not in the spec
//   - two tasks of the wave have overlapping editable directories or locale key prefixes
// WARN (exit 0):
//   - an auto Done criteria AC comes from a spec file the task does not list under "Files to read"
//   - an open question without an owner decision affects an FR the wave reads
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseWave, waveOfTaskFile } from "./wave-number.mjs";

const args = process.argv.slice(2);
const wave = parseWave(args[0]);
const rootArg = args.indexOf("--root");
const root = rootArg > -1 ? args[rootArg + 1] : ".";
if (Number.isNaN(wave)) {
  console.error("usage: node scripts/wave-analyze.mjs <N> [--root DIR]");
  process.exit(2);
}

const SECTIONS = ["Goal", "Files to read", "Editable directories", "Do not modify", "Deliverables", "Done criteria", "Out of scope"];
const read = (p) => readFileSync(join(root, p), "utf8");
const section = (text, name) => text.split(`\n## ${name}\n`)[1]?.split(/\n## /)[0] ?? "";
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
// Paths in a section, ignoring parenthetical remarks such as "(see `x.md`)".
const paths = (s) => ticks(s.replace(/\([^)]*\)/g, "")).filter((p) => /^(packages|docs|locales|tests|e2e|data|scripts|\.github)\/|^[\w.-]+\.md$/.test(p));

// AC id -> verification kind (auto, manual, real-aws)
const kind = new Map();
for (const m of read("docs/tasks/ac-status.md").matchAll(/^\| (AC-\d+\.\d+) \| .* \| (auto|manual|real-aws) \| .* \| \S+ \|$/gm)) kind.set(m[1], m[2]);
// AC id -> spec file that defines it
const acFile = new Map();
for (const f of readdirSync(join(root, "docs/spec")).filter((n) => /^fr-.*\.md$/.test(n))) {
  for (const m of read(`docs/spec/${f}`).matchAll(/^- (AC-\d+\.\d+)/gm)) acFile.set(m[1], `docs/spec/${f}`);
}

function acsInLine(line) {
  const out = new Set();
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)/g)) out.add(`AC-${m[1]}.${m[2]}`);
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)\s+to\s+(?:AC-)?(?:(\d+)\.)?(\d+)/g)) {
    for (let i = Number(m[2]); i <= Number(m[4]); i++) out.add(`AC-${m[1]}.${i}`);
  }
  const first = line.match(/AC-(\d+)\./);
  if (first) {
    for (const m of line.matchAll(/(?<![\w.])(\d+)\.(\d+)(?![\d.])/g)) if (m[1] === first[1]) out.add(`AC-${m[1]}.${m[2]}`);
  }
  return out;
}

const fails = [];
const warns = [];
const tasks = [];
for (const f of readdirSync(join(root, "docs/tasks")).filter((n) => /^w\d.*\.md$/.test(n)).sort()) {
  const text = read(`docs/tasks/${f}`);
  if (waveOfTaskFile(text) !== wave) continue;
  const name = f.replace(/\.md$/, "");
  for (const s of SECTIONS) if (!text.includes(`\n## ${s}\n`)) fails.push(`${name}: missing section "## ${s}"`);

  const toRead = paths(section(text, "Files to read"));
  for (const p of toRead) if (!existsSync(join(root, p))) fails.push(`${name}: file to read does not exist: ${p}`);

  const acs = new Set();
  for (const line of section(text, "Done criteria").split("\n")) for (const a of acsInLine(line)) acs.add(a);
  for (const a of acs) {
    const src = acFile.get(a);
    if (!src) fails.push(`${name}: ${a} is not in the spec`);
    else if (kind.get(a) === "auto" && !toRead.includes(src)) warns.push(`${name}: ${a} comes from ${src}, which is not under "Files to read"`);
  }

  const editable = section(text, "Editable directories");
  const dirs = paths(editable).filter((p) => p.endsWith("/") && p !== "locales/");
  const localeLine = editable.split("\n").find((l) => l.includes("`locales/`")) ?? "";
  const prefixes = ticks(localeLine).filter((p) => /^[a-z]+\.$/.test(p));
  tasks.push({ name, dirs, prefixes, toRead });
}

if (!tasks.length) fails.push(`no task file declares "> Wave: ${wave}"`);

for (let i = 0; i < tasks.length; i++) {
  for (let j = i + 1; j < tasks.length; j++) {
    const [a, b] = [tasks[i], tasks[j]];
    for (const x of a.dirs) for (const y of b.dirs) {
      if (x.startsWith(y) || y.startsWith(x)) fails.push(`${a.name} and ${b.name}: overlapping editable directories ${x} and ${y}`);
    }
    for (const p of a.prefixes) if (b.prefixes.includes(p)) fails.push(`${a.name} and ${b.name}: both add locale keys under ${p}`);
  }
}

// Open questions: | # | question | options | affects | owner decision |
const read2fr = new Set();
for (const t of tasks) for (const p of t.toRead) {
  const m = p.match(/fr-(\d+)(?:-(\d)(?=-))?/);
  if (m) read2fr.add(m[2] ? `FR-${Number(m[1])}.${m[2]}` : `FR-${Number(m[1])}`);
}
for (const line of read("docs/spec/open-questions.md").split("\n")) {
  const cells = line.split("|").map((c) => c.trim());
  if (cells.length < 7 || !/^\d+$/.test(cells[1]) || cells[5]) continue;
  const hit = cells[4].split(/,\s*/).filter((fr) => read2fr.has(fr));
  if (hit.length) warns.push(`open question #${cells[1]} (${cells[2]}) affects ${hit.join(", ")} and has no owner decision`);
}

console.log(`wave ${wave} tasks: ${tasks.map((t) => t.name).join(", ") || "none"}`);
for (const t of tasks) console.log(`  ${t.name}: dirs ${t.dirs.join(" ") || "-"}; locale prefixes ${t.prefixes.join(" ") || "-"}`);
console.log(`\nFAIL (${fails.length})${fails.map((x) => `\n  - ${x}`).join("")}`);
console.log(`WARN (${warns.length})${warns.map((x) => `\n  - ${x}`).join("")}`);
console.log(`\nwave-analyze ${wave}: ${fails.length ? "FAIL" : "PASS"}`);
process.exitCode = fails.length ? 1 : 0;
