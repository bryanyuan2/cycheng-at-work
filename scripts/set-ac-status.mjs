// Updates the Status column of docs/tasks/ac-status.md without hand-editing the table.
//   --wave N            every auto AC whose owner tasks are all in waves <= N and that a test
//                       names at the start of its title (`it("AC-x.y: …")`) becomes auto-pass
//   --set AC-x.y=status explicit change (todo, auto-pass, manual-pass, waived); repeatable
//   --dry-run           print the changes only
// Run it only after `npm run verify -- --wave N` passed, so "has a test" also means "the test passes".
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseWave, waveOfTask } from "./wave-number.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = join(root, "docs/tasks/ac-status.md");
const STATUSES = new Set(["todo", "auto-pass", "manual-pass", "waived"]);
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const waveIdx = args.indexOf("--wave");
const maxWave = waveIdx > -1 ? parseWave(args[waveIdx + 1]) : undefined;
if (maxWave !== undefined && Number.isNaN(maxWave)) {
  console.error(`not a wave number: ${args[waveIdx + 1]}`);
  process.exit(2);
}
const explicit = new Map();
args.forEach((a, i) => {
  if (a !== "--set") return;
  const [id, status] = (args[i + 1] ?? "").split("=");
  if (!/^AC-\d+\.\d+$/.test(id ?? "") || !STATUSES.has(status ?? "")) {
    console.error(`bad --set value: ${args[i + 1]} (expected AC-x.y=${[...STATUSES].join("|")})`);
    process.exit(2);
  }
  explicit.set(id, status);
});
if (maxWave === undefined && explicit.size === 0) {
  console.error("usage: node scripts/set-ac-status.mjs [--wave N] [--set AC-x.y=status ...] [--dry-run]");
  process.exit(2);
}

// AC ids that start a test title, in any *.test.* / *.spec.* file.
const named = new Set();
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if ([".git", "node_modules", "dist", "coverage", ".cache"].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(test|spec)\.(ts|tsx|mjs|js)$/.test(name)) {
      for (const m of readFileSync(p, "utf8").matchAll(/\b(?:it|test)(?:\.each\([^)]*\))?\(\s*[`"'](AC-\d+\.\d+)\b/g)) named.add(m[1]);
    }
  }
};
if (maxWave !== undefined) walk(root);

const changes = [];
const text = readFileSync(file, "utf8").replace(
  /^(\| (AC-\d+\.\d+) \| .* \| (auto|manual|real-aws) \| (.*) \| )(\S+)( \|)$/gm,
  (line, head, id, kind, owners, status, tail) => {
    let next = explicit.get(id);
    if (!next && maxWave !== undefined && kind === "auto" && status === "todo") {
      const waves = owners.split(/[、,]\s*/).map(waveOfTask);
      if (Math.max(...waves) <= maxWave && named.has(id)) next = "auto-pass";
    }
    if (!next || next === status) return line;
    changes.push(`${id}: ${status} -> ${next}`);
    return `${head}${next}${tail}`;
  },
);
const unknown = [...explicit.keys()].filter((id) => !text.includes(`| ${id} |`));
if (unknown.length) {
  console.error(`not in ac-status.md: ${unknown.join(", ")}`);
  process.exit(1);
}
console.log(changes.length ? changes.join("\n") : "no changes");
if (!dryRun && changes.length) writeFileSync(file, text);
