// Prints, in one go, everything a task-runner needs to start one task:
// its ACs (verification type, status, shared owners), the task file, and the files it lists under "Files to read".
// CLAUDE.md is skipped (already loaded); the shared API reference is linked, not inlined.
// Usage: node scripts/task-context.mjs <task, e.g. w2-cli> [--no-files]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const task = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!task || !existsSync(join(root, `docs/tasks/${task}.md`))) {
  console.error("usage: node scripts/task-context.mjs <task> [--no-files]   (task file must exist under docs/tasks/)");
  process.exit(2);
}
const read = (p) => readFileSync(join(root, p), "utf8");
const taskFile = read(`docs/tasks/${task}.md`);

// ACs owned by this task, from the tracking table.
const rows = [];
for (const m of read("docs/tasks/ac-status.md").matchAll(/^\| (AC-\d+\.\d+) \| .* \| (\S+) \| ([^|]+) \| (\S+) \|$/gm)) {
  const owners = m[3].split(/[、,]\s*/).map((s) => s.trim());
  if (owners.includes(task)) rows.push({ id: m[1], kind: m[2], others: owners.filter((o) => o !== task), status: m[4] });
}

// Full AC text from the spec.
const acText = new Map();
for (const name of readdirSync(join(root, "docs/spec")).filter((n) => /^fr-.*\.md$/.test(n))) {
  for (const m of read(`docs/spec/${name}`).matchAll(/^- (AC-\d+\.\d+)(?: \([^)]*\))?:(.*)$/gm)) acText.set(m[1], m[2].trim());
}

let out = `# Context for ${task}\n\n`;
out += "Shared contract: read `packages/shared/API.md` (do not read the shared source). Test patterns: `docs/testing.md`.\n";
out += "Finish with `npm run verify -- --wave N`.\n\n## ACs owned by this task\n\n";
out += "| AC | verification | status | also owned by | text |\n|---|---|---|---|---|\n";
for (const r of rows) {
  const text = (acText.get(r.id) ?? "(see spec)").replace(/\|/g, "\\|");
  out += `| ${r.id} | ${r.kind} | ${r.status} | ${r.others.join(", ") || "-"} | ${text} |\n`;
}
out += "\nOnly `auto` ACs need tests. For `manual` and `real-aws`, automate only configuration checks.\n";
out += "When another task also owns an AC, do only this task's half (see the task file).\n";

out += `\n---\n\n# docs/tasks/${task}.md\n\n${taskFile}`;
if (!process.argv.includes("--no-files")) {
  const listed = (taskFile.split("## Files to read")[1]?.split(/\n## /)[0] ?? "").matchAll(/`([^`]+\.md)`/g);
  for (const [, p] of listed) {
    if (p === "CLAUDE.md" || p === `docs/tasks/${task}.md` || !existsSync(join(root, p))) continue;
    out += `\n---\n\n# ${p}\n\n${read(p)}`;
  }
}
process.stdout.write(out);
