// Points a bug fix at the few files that matter, so the session reads neither the spec nor the task files.
// Usage: node scripts/bug-context.mjs [AC-x.y ...] [<repo path> ...] [--grep <words>]
//   AC-x.y        the AC's text and spec file, verification kind, owner tasks, status, and every test that names it
//   <repo path>   the tasks whose "Editable directories" hold the path, and the test files that import it
//   --grep words  ACs whose text contains every word (case ignored): maps a bug report to ACs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { editablePaths, isAllowed, section } from "./editable-dirs.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const gi = args.indexOf("--grep");
const words = gi > -1 ? args.slice(gi + 1).join(" ").toLowerCase().split(/\s+/).filter(Boolean) : [];
const targets = gi > -1 ? args.slice(0, gi) : args;
if (!targets.length && !words.length) {
  console.error("usage: node scripts/bug-context.mjs [AC-x.y ...] [<repo path> ...] [--grep <words>]");
  process.exit(2);
}
const read = (p) => readFileSync(join(root, p), "utf8");

// AC text, by spec file.
const acs = new Map();
for (const name of readdirSync(join(root, "docs/spec")).filter((n) => /^fr-.*\.md$/.test(n))) {
  for (const m of read(`docs/spec/${name}`).matchAll(/^- (AC-\d+\.\d+)(?: \([^)]*\))?:(.*)$/gm)) {
    acs.set(m[1], { file: `docs/spec/${name}`, text: m[2].trim() });
  }
}
// Verification kind, owners and status, from the tracking table.
const status = new Map();
for (const m of read("docs/tasks/ac-status.md").matchAll(/^\| (AC-\d+\.\d+) \| .* \| (\S+) \| ([^|]+) \| (\S+) \|$/gm)) {
  status.set(m[1], { kind: m[2], owners: m[3].trim(), status: m[4] });
}
// Test files, read once.
const tests = [];
const walk = (dir) => {
  for (const name of readdirSync(join(root, dir))) {
    if (["node_modules", ".git", "dist", "coverage", ".cache"].includes(name) || name.startsWith(".")) continue;
    const p = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, p)).isDirectory()) walk(p);
    else if (/\.(test|spec)\.(ts|tsx|mjs|js)$/.test(name)) tests.push({ path: p, lines: read(p).split("\n") });
  }
};
walk("");

const out = [];
const short = (s, n = 160) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

for (const ac of targets.filter((t) => /^AC-\d+\.\d+$/.test(t))) {
  const a = acs.get(ac);
  const s = status.get(ac);
  out.push(`## ${ac}${a ? ` (${a.file})` : " (not in the spec)"}`);
  if (a) out.push(a.text);
  if (s) out.push(`kind: ${s.kind} · owners: ${s.owners} · status: ${s.status}`);
  const hits = [];
  const re = new RegExp(`${ac.replace(".", "\\.")}(?!\\d)`);
  for (const t of tests) t.lines.forEach((l, i) => { if (re.test(l)) hits.push(`  ${t.path}:${i + 1}  ${short(l.trim(), 120)}`); });
  out.push(hits.length ? `tests:\n${hits.join("\n")}` : "tests: none name this AC", "");
}

const taskFiles = readdirSync(join(root, "docs/tasks")).filter((n) => /^w\d.*\.md$/.test(n));
for (const p of targets.filter((t) => !/^AC-\d+\.\d+$/.test(t))) {
  out.push(`## ${p}`);
  const owners = taskFiles.filter((f) => isAllowed(p, editablePaths(section(read(`docs/tasks/${f}`), "Editable directories"))));
  out.push(`owner tasks: ${owners.map((f) => f.replace(/\.md$/, "")).join(", ") || "none (outside every task's Editable directories)"}`);
  const stem = basename(p, extname(p));
  const imp = new RegExp(`from ["'][^"']*\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\.[jt]sx?)?["']`);
  const users = tests.filter((t) => t.path !== p && t.lines.some((l) => imp.test(l))).map((t) => `  ${t.path}`);
  out.push(users.length ? `tests importing it:\n${users.join("\n")}` : "tests importing it: none", "");
}

if (words.length) {
  const found = [...acs].filter(([, a]) => words.every((w) => a.text.toLowerCase().includes(w)));
  out.push(`## ACs matching "${words.join(" ")}": ${found.length}`);
  for (const [id, a] of found.slice(0, 20)) out.push(`  ${id} (${basename(a.file)}, ${status.get(id)?.kind ?? "?"}): ${short(a.text)}`);
  if (found.length > 20) out.push(`  … ${found.length - 20} more; add a word to narrow`);
}
process.stdout.write(`${out.join("\n").trimEnd()}\n`);
