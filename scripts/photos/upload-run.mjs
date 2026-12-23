#!/usr/bin/env node
// Runs `npm run upload -- <source> [flags]`, keeps the full log out of the conversation and prints
// only progress lines and the redacted summary.
//
//   node scripts/photos/upload-run.mjs <source> [--dry-run] [--retry-failed] [--refresh-meta] [--tags a,b]
//        [--interrupt-after N] [--every N] [--max-list N]
//
// --interrupt-after N  sends SIGINT (like Ctrl+C) to the upload once N photos were added by this run
//                      (counted from data/ledger.jsonl), for the AC-10.2 interruption.
// --every N            progress line every N added photos (default 100).
// --max-list N         names shown per summary list (default 20); the full log has them all.
// The full log goes to .cache/upload-logs/upload-<time>.log (git-ignored). Exit code: the upload's.
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { dataDir, logDir, parseArgs, say, setSource } from "./lib.mjs";

const opts = parseArgs(process.argv.slice(2), ["interrupt-after", "every", "max-list", "tags"]);
if (opts._.length !== 1) {
  console.error("usage: node scripts/photos/upload-run.mjs <source> [--dry-run] [--retry-failed] [--refresh-meta] [--tags a,b] [--interrupt-after N] [--every N] [--max-list N]");
  process.exit(2);
}
const source = setSource(opts._[0]);
const interruptAfter = opts["interrupt-after"] ? Number(opts["interrupt-after"]) : 0;
const every = Number(opts.every ?? 100);
const maxList = Number(opts["max-list"] ?? 20);
const passThrough = ["dry-run", "retry-failed", "refresh-meta"].filter((f) => opts[f]).map((f) => `--${f}`);
if (opts.tags) passThrough.push("--tags", opts.tags);

mkdirSync(logDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const logPath = join(logDir, `upload-${stamp}.log`);
const log = createWriteStream(logPath);

const ledgerPath = join(dataDir, "ledger.jsonl");
const ledgerLines = () => (existsSync(ledgerPath) ? readFileSync(ledgerPath, "utf8").split("\n").filter(Boolean) : []);
const startLines = ledgerLines().length;
const addedSoFar = () => ledgerLines().slice(startLines).filter((l) => l.includes('"status":"done"')).length;
const failedSoFar = () => ledgerLines().slice(startLines).filter((l) => l.includes('"status":"failed"')).length;

const t0 = Date.now();
const mins = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`;
say(`upload ${["<source>", ...passThrough].join(" ")}  (log: .cache/upload-logs/upload-${stamp}.log)`);

// Own process group, so SIGINT reaches npm and node like Ctrl+C in a terminal.
const child = spawn("npm", ["run", "upload", "--", source, ...passThrough], { cwd: join(dataDir, ".."), detached: true });
let out = "";
const onData = (chunk) => {
  log.write(chunk);
  out += chunk;
};
child.stdout.on("data", onData);
child.stderr.on("data", onData);

let interrupted = false;
let lastReported = 0;
let lastSize = statSync(ledgerPath, { throwIfNoEntry: false })?.size ?? 0;
const timer = setInterval(() => {
  const size = statSync(ledgerPath, { throwIfNoEntry: false })?.size ?? 0;
  if (size === lastSize) return;
  lastSize = size;
  const added = addedSoFar();
  if (added - lastReported >= every) {
    lastReported = added - (added % every);
    say(`progress: added ${added}, failed ${failedSoFar()}, ${mins()}`);
  }
  if (interruptAfter && !interrupted && added >= interruptAfter) {
    interrupted = true;
    say(`interrupting (SIGINT) after ${added} added, ${mins()}`);
    process.kill(-child.pid, "SIGINT");
  }
}, 2000);

// Forward our own Ctrl+C to the group too.
process.on("SIGINT", () => process.kill(-child.pid, "SIGINT"));

child.on("close", (code, signal) => {
  clearInterval(timer);
  log.end();
  const lines = out.split("\n");
  const start = lines.findIndex((l) => /^(Dry run:|Skipped as unsupported:|Failed:|Summary:)/.test(l));
  say(`exit: ${code ?? signal}, ${mins()}, added this run (ledger): ${addedSoFar()}, failed: ${failedSoFar()}${interrupted ? ", interrupted on purpose" : ""}`);
  const warnings = lines.filter((l) => /^(warning|failed):/.test(l) && !l.startsWith("warning: skipped as unsupported"));
  if (warnings.length) {
    say(`log warnings/failures (${warnings.length}):`);
    for (const l of warnings.slice(0, maxList)) say(`  ${l}`);
  }
  if (start < 0) {
    say("no summary printed; last log lines:");
    for (const l of lines.filter(Boolean).slice(-8)) say(`  ${l}`);
  } else {
    // Print the summary, keeping at most maxList names per list.
    let inList = 0;
    let hidden = 0;
    const flush = () => {
      if (hidden) say(`  ... ${hidden} more (see the log)`);
      hidden = 0;
    };
    for (const l of lines.slice(start)) {
      if (!l) continue;
      if (l.startsWith("  ") && inList) {
        if (inList++ <= maxList) say(l.replace(/^ {2}(?!<)/, "  <source>/"));
        else hidden++;
        continue;
      }
      flush();
      inList = /:$/.test(l) && l !== "Summary:" ? 1 : 0;
      say(l);
    }
    flush();
  }
  process.exit(typeof code === "number" ? code : 1);
});
