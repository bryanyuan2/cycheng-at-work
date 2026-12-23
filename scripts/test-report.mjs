#!/usr/bin/env node
// Turns Vitest's JSON report into a short Markdown summary for a PR comment.
// Usage: node scripts/test-report.mjs <vitest.json> [--sha <commit>] [--run-url <url>]
// Prints the Markdown to stdout. The first line is a hidden marker so CI can
// find and update its own comment instead of adding a new one on every push.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MARKER = "<!-- unit-test-report -->";

function parseArgs(argv) {
  const args = { file: undefined, sha: undefined, runUrl: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--sha") args.sha = argv[++i];
    else if (a === "--run-url") args.runUrl = argv[++i];
    else args.file = a;
  }
  if (!args.file) {
    console.error("usage: node scripts/test-report.mjs <vitest.json> [--sha <commit>] [--run-url <url>]");
    process.exit(2);
  }
  return args;
}

/** "packages/site/src/x.test.tsx" -> "site", "locales/x.test.ts" -> "locales". */
function workspaceOf(file, root) {
  const parts = path.relative(root, file).split(path.sep);
  return parts[0] === "packages" && parts.length > 1 ? parts[1] : parts[0];
}

function seconds(ms) {
  return `${(ms / 1000).toFixed(1)} s`;
}

export function buildReport(report, { root = process.cwd(), sha, runUrl } = {}) {
  const rows = new Map();
  const acIds = new Set();
  let acTests = 0;
  let end = report.startTime;

  for (const file of report.testResults) {
    end = Math.max(end, file.endTime);
    const ws = workspaceOf(file.name, root);
    const row = rows.get(ws) ?? { files: 0, tests: 0, passed: 0, failed: 0, skipped: 0 };
    row.files++;
    for (const t of file.assertionResults) {
      row.tests++;
      if (t.status === "passed") row.passed++;
      else if (t.status === "failed") row.failed++;
      else row.skipped++;
      const m = /^(AC-\d+\.\d+)\b/.exec(t.title);
      if (m) {
        acTests++;
        acIds.add(m[1]);
      }
    }
    rows.set(ws, row);
  }

  const total = { files: 0, tests: 0, passed: 0, failed: 0, skipped: 0 };
  for (const r of rows.values()) for (const k of Object.keys(total)) total[k] += r[k];

  const ok = report.success && total.failed === 0;
  const lines = [MARKER, `## ${ok ? "✅" : "❌"} Unit test report`, ""];
  const meta = [`**${total.passed}/${total.tests}** tests passed`, `${total.files} files`, seconds(end - report.startTime)];
  if (sha) meta.push(`commit \`${sha.slice(0, 7)}\``);
  lines.push(meta.join(" · "), "");

  lines.push("| Workspace | Files | Tests | Passed | Failed | Skipped |", "| --- | ---: | ---: | ---: | ---: | ---: |");
  for (const [ws, r] of [...rows].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`| ${ws} | ${r.files} | ${r.tests} | ${r.passed} | ${r.failed} | ${r.skipped} |`);
  }
  lines.push(`| **Total** | **${total.files}** | **${total.tests}** | **${total.passed}** | **${total.failed}** | **${total.skipped}** |`, "");

  lines.push(`AC-tagged tests: ${acTests}, covering ${acIds.size} acceptance criteria.`, "");

  const slowest = report.testResults
    .map((f) => ({ name: path.relative(root, f.name), ms: f.endTime - f.startTime }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 5);
  lines.push("<details><summary>Slowest test files</summary>", "");
  lines.push("| File | Time |", "| --- | ---: |");
  for (const f of slowest) lines.push(`| \`${f.name}\` | ${seconds(f.ms)} |`);
  lines.push("", "</details>", "");

  if (runUrl) lines.push(`[CI run](${runUrl})`);
  return lines.join("\n").trimEnd() + "\n";
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs(process.argv.slice(2));
  const report = JSON.parse(readFileSync(args.file, "utf8"));
  process.stdout.write(buildReport(report, { sha: args.sha, runUrl: args.runUrl }));
}
