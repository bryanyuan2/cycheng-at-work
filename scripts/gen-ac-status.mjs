// Regenerates docs/tasks/ac-status.md from the spec and task files.
// The status column is preserved from the existing file when present.
// Usage: node scripts/gen-ac-status.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const specDir = "docs/spec";
const taskDir = "docs/tasks";
const out = `${taskDir}/ac-status.md`;
const manual = new Set(["AC-7.2", "AC-8.6", "AC-8.12", "AC-9.1", "AC-9.2", "AC-11.1", "AC-11.8", "AC-16.9", "AC-17.12"]);
const real = new Set(["AC-6.1", "AC-6.2", "AC-6.3", "AC-6.5", "AC-6.6", "AC-6.7", "AC-8.25", "AC-8.26", "AC-8.27", "AC-10.1", "AC-10.2", "AC-10.3"]);

const prev = new Map();
if (existsSync(out)) {
  for (const m of readFileSync(out, "utf8").matchAll(/^\| (AC-\d+\.\d+) \|.*\| (\S+) \|$/gm)) prev.set(m[1], m[2]);
}

const rows = [];
for (const f of readdirSync(specDir).filter((n) => /^fr-.*\.md$/.test(n)).sort()) {
  const t = readFileSync(`${specDir}/${f}`, "utf8");
  for (const m of t.matchAll(/^- (AC-\d+\.\d+)(?: \([^)]*\))?:(.*)$/gm)) {
    rows.push({ id: m[1], txt: m[2].trim().replace(/\|/g, "\\|").replace(/`/g, "").slice(0, 80) });
  }
}

const parse = (line) => {
  const o = new Set();
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)/g)) o.add(`AC-${m[1]}.${m[2]}`);
  for (const m of line.matchAll(/AC-(\d+)\.(\d+)\s+to\s+(?:AC-)?(?:(\d+)\.)?(\d+)/g)) {
    for (let i = +m[2]; i <= +m[4]; i++) o.add(`AC-${m[1]}.${i}`);
  }
  const first = line.match(/AC-(\d+)\./);
  if (first) for (const m of line.matchAll(/(?<![\w.])(\d+)\.(\d+)(?![\d.])/g)) if (m[1] === first[1]) o.add(`AC-${m[1]}.${m[2]}`);
  return o;
};

const own = new Map();
for (const f of readdirSync(taskDir).filter((n) => /^w\d.*\.md$/.test(n)).sort()) {
  const t = readFileSync(`${taskDir}/${f}`, "utf8");
  const a = t.indexOf("## Done criteria");
  if (a < 0) continue;
  const e = t.indexOf("## Out of scope");
  for (const l of t.slice(a, e > a ? e : undefined).split("\n")) {
    for (const id of parse(l)) own.set(id, [...new Set([...(own.get(id) ?? []), f.replace(".md", "")])]);
  }
}

const num = (id) => id.slice(3).split(".").map(Number);
rows.sort((x, y) => { const a = num(x.id), b = num(y.id); return a[0] - b[0] || a[1] - b[1]; });

let md = `# AC tracking table

The Status column is updated after each wave (\`node scripts/set-ac-status.mjs --wave N\`). When task files or the spec change, regenerate with \`node scripts/gen-ac-status.mjs\` (statuses are kept).

Verification: auto is an automated test; manual means real devices or real GitHub, verified by the owner; real-aws means real AWS, verified by the owner. Several owner tasks mean either mock and real verification in layers, or a data layer half and a UI half (see rule 8 in \`docs/tasks/README.md\`).

Status values: todo, auto-pass, manual-pass, waived.

| AC | Summary | Verification | Owner tasks | Status |
|---|---|---|---|---|
`;
for (const r of rows) {
  const m = real.has(r.id) ? "real-aws" : manual.has(r.id) ? "manual" : "auto";
  md += `| ${r.id} | ${r.txt} | ${m} | ${(own.get(r.id) ?? ["(none)"]).join(", ")} | ${prev.get(r.id) ?? "todo"} |\n`;
}
writeFileSync(out, md);
console.log(`${rows.length} rows written to ${out}`);
