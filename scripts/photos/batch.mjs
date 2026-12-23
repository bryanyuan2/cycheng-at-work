#!/usr/bin/env node
// One command for a batch of new photos: inventory, dry run, upload, sync, then the checks.
// Prints only summaries (redacted); full logs go to .cache/upload-logs/.
//
//   node scripts/photos/batch.mjs <folder> [--dry-run] [--tags a,b] [--sample N] [--skip-checks]
//
// Steps:
//   1. inventory.mjs --exif --md5    stops here when nothing in <folder> is new
//   2. upload-run.mjs --dry-run      stops here with --dry-run
//   3. upload-run.mjs [--tags]       new photos are downloadable by default
//   4. npm run sync                  creates their download copies; never deletes (no --yes), so a
//                                    pending delete makes this step fail instead of removing files
//   5. state.mjs --s3                records, ledger, snapshot and S3 agree
//   6. cdn-check.mjs --since <start> one new photo through CloudFront and direct S3
//   7. exif-check.mjs --since <start> EXIF of up to N new photos (default 10) against exiftool
// Git, the admin tool and the PR are not part of it (see the upload-photos skill / README).
// Exit code: 0 when every step passed.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { dataDir, parseArgs, readLedger, say, setSource } from "./lib.mjs";

const opts = parseArgs(process.argv.slice(2), ["tags", "sample"]);
if (opts._.length !== 1) {
  console.error("usage: node scripts/photos/batch.mjs <folder> [--dry-run] [--tags a,b] [--sample N] [--skip-checks]");
  process.exit(2);
}
const folder = setSource(opts._[0]);
const here = import.meta.dirname;
const results = [];

function step(name, script, args, { capture = false } = {}) {
  say("");
  say(`### ${name}`);
  const r = script
    ? spawnSync(process.execPath, [join(here, script), ...args], { stdio: capture ? "pipe" : "inherit", encoding: "utf8" })
    : spawnSync(args[0], args.slice(1), { cwd: join(dataDir, ".."), encoding: "utf8", maxBuffer: 1 << 28 });
  results.push([name, r.status === 0]);
  return r;
}

function finish() {
  say("");
  say("### Result");
  for (const [name, ok] of results) say(`- ${ok ? "PASS" : "FAIL"} ${name}`);
  process.exit(results.every((r) => r[1]) ? 0 : 1);
}

const before = [...readLedger().values()].filter((e) => e.status === "done").length;
const inv = step("1. Inventory", "inventory.mjs", [folder, "--exif", "--md5"], { capture: true });
process.stdout.write(inv.stdout ?? "");
const fresh = Number(/ new: (\d+)/.exec(inv.stdout ?? "")?.[1] ?? "NaN");
if (fresh === 0) {
  say("nothing new in this folder: stopping");
  finish();
}

const tags = opts.tags ? ["--tags", opts.tags] : [];
step("2. Upload dry run", "upload-run.mjs", [folder, "--dry-run", "--max-list", "10", ...tags]);
if (opts["dry-run"]) finish();

const start = new Date().toISOString();
step("3. Upload", "upload-run.mjs", [folder, ...tags]);
const after = [...readLedger().values()].filter((e) => e.status === "done").length;
say(`photos in the gallery: ${before} -> ${after} (+${after - before})`);

const sync = step("4. Sync download copies", null, ["npm", "run", "sync"]);
const text = `${sync.stdout}${sync.stderr}`;
const summary = text.slice(text.indexOf("Sync summary:"));
say(text.includes("Sync summary:") ? summary.split("\n").filter((l) => l && !l.startsWith("npm ")).join("\n") : text.trim().split("\n").slice(-6).join("\n"));

if (!opts["skip-checks"]) {
  step("5. State", "state.mjs", ["--s3"]);
  if (after > before) {
    step("6. CDN check (one new photo)", "cdn-check.mjs", ["--since", start]);
    step("7. EXIF check (new photos)", "exif-check.mjs", [folder, "--since", start, "--sample", opts.sample ?? "10"]);
  }
}
finish();
