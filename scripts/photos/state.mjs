#!/usr/bin/env node
// State check: data/ records, ledger and sync snapshot, and (with --s3) the bucket, in one table.
//
//   node scripts/photos/state.mjs [--s3]
//
// Checks (PASS/FAIL):
//   records = ledger `done` (latest line per MD5)
//   every record is in the sync snapshot with the same downloadable/hidden state (nothing to sync)
//   --s3: originals/ = done; thumb/, medium/, large/ = records each;
//         downloads/ keys = the public downloadable photos exactly (AC-6.5, AC-8.27)
// Uses the CLI profile from .env (AWS_PROFILE); needs a valid SSO login for --s3.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { countBy, dataDir, parseArgs, pass, readLedger, readPhotos, s3Count, s3Keys, say, yearKeyOf } from "./lib.mjs";

const opts = parseArgs(process.argv.slice(2));
const photos = readPhotos();
const ledger = readLedger();
const status = countBy([...ledger.values()], (e) => e.status);
const pub = photos.filter((p) => !p.hidden);
const dl = pub.filter((p) => p.downloadable);

say("## data/");
say(`records: ${photos.length}  public: ${pub.length}  hidden: ${photos.length - pub.length}  downloadable (public): ${dl.length}  with geo: ${photos.filter((p) => p.geo).length}`);
say(`per year: ${Object.entries(countBy(photos, yearKeyOf)).map(([y, n]) => `${y} ${n}`).join(", ")}`);
say(`ledger (latest per MD5): ${Object.entries(status).map(([s, n]) => `${s} ${n}`).join(", ") || "empty"}`);

const checks = [];
checks.push(["records = ledger done", photos.length === (status.done ?? 0), `${photos.length} vs ${status.done ?? 0}`]);

const snapFile = join(dataDir, ".sync-state.json");
if (existsSync(snapFile)) {
  const snap = JSON.parse(readFileSync(snapFile, "utf8")).photos ?? {};
  const pending = photos.filter((p) => {
    const s = snap[p.id];
    return !s || s.downloadable !== p.downloadable || s.hidden !== p.hidden;
  }).length;
  checks.push(["sync snapshot matches records (nothing to sync)", pending === 0, `${pending} differ`]);
} else {
  checks.push(["sync snapshot exists", false, "no data/.sync-state.json"]);
}

if (opts.s3) {
  const counts = Object.fromEntries(["originals/", "thumb/", "medium/", "large/"].map((p) => [p, s3Count(p)]));
  say("");
  say("## S3");
  const dlKeys = s3Keys("downloads/").sort();
  say(`originals/ ${counts["originals/"]}  thumb/ ${counts["thumb/"]}  medium/ ${counts["medium/"]}  large/ ${counts["large/"]}  downloads/ ${dlKeys.length}`);
  checks.push(["originals/ = ledger done", counts["originals/"] === (status.done ?? 0), `${counts["originals/"]}`]);
  for (const p of ["thumb/", "medium/", "large/"]) checks.push([`${p} = records`, counts[p] === photos.length, `${counts[p]}`]);
  const want = dl.map((p) => p.original.key.replace(/^originals\//, "downloads/")).sort();
  const extra = dlKeys.filter((k) => !want.includes(k)).length;
  const missing = want.filter((k) => !dlKeys.includes(k)).length;
  checks.push(["downloads/ = public downloadable photos", extra === 0 && missing === 0, `extra ${extra}, missing ${missing}`]);
}

say("");
say("| Check | Result | Detail |");
say("| --- | --- | --- |");
for (const [name, ok, detail] of checks) say(`| ${name} | ${pass(ok)} | ${detail} |`);
process.exitCode = checks.every((c) => c[1]) ? 0 : 1;
