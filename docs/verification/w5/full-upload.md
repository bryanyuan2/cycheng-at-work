# Full upload summary check

Status: **pass** (2026-12-23). Runbook step 17 in [README.md](README.md).

Covers: AC-10.1, AC-10.2 (second batch, interruption and rerun), DoD C "the full upload has been run
once, with recorded results".

## Prerequisites

- The 50-photo batch is uploaded and merged ([batch-50.md](batch-50.md)).
- A clean working tree on `task/w5-verify` (`git status` empty).

## Runs

Shortcut: `node scripts/photos/inventory.mjs <source> --exif --md5` covers step 1, `node scripts/photos/upload-run.mjs <source> [--interrupt-after N]` steps 2 to 5 (add `--dry-run` for step 2), and `node scripts/photos/state.mjs --s3` step 6.

```sh
# 1. Count the files in the source per extension (expected total, about 2000 photos)
find <source> -type f ! -name '.*' | sed 's/.*\.//' | tr 'A-Z' 'a-z' | sort | uniq -c
find <source> -type f ! -name '.*' | wc -l

# 2. Dry run (the tail keeps only the counts; the file lists AC-10.1 needs come from step 4)
npm run upload -- <source> --dry-run | tail -n 12

# 3. Real run; press Ctrl+C once after some photos are added
npm run upload -- <source>

# 4. Rerun to finish the rest
npm run upload -- <source>

# 5. Final rerun, must add 0
npm run upload -- <source>

# 6. Count records and ledger entries
node -e 'const fs=require("fs");let n=0;for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))n+=JSON.parse(fs.readFileSync("data/"+f,"utf8")).length;console.log("records",n)'
# Ledger status per MD5: the ledger is append-only and the last line of each MD5 wins
node -e 'const fs=require("fs");const L=new Map();for(const l of fs.readFileSync("data/ledger.jsonl","utf8").split("\n").filter(Boolean)){const e=JSON.parse(l);L.set(e.md5,e)}const c={};for(const e of L.values())c[e.status]=(c[e.status]||0)+1;console.log(c)'
aws s3 ls s3://<bucket>/originals/ --recursive --profile <cli-profile> | wc -l
```

If photos failed, rerun with `npm run upload -- <source> --retry-failed` and record that run too.

Note: the summary of `.`-files (for example `.DS_Store`) depends on the scan; if they appear under
"Skipped as unsupported", count them in the total of step 1 (drop the `! -name '.*'` filter).

## Paste back

Paths redacted to `<source>/<file>`.

- Step 1 per-extension counts and total: `2210 jpg`, `18 png`, `1 gif`; total 2229 (6.04 GB). No
  `.`-files. `inventory.mjs --md5`: 2228 supported, 73 byte-identical extra copies in 72 groups,
  2155 unique MD5 (50 already done, 2105 new).
- Step 3 (`upload-run.mjs <source> --interrupt-after 300`; the wrapper sends Ctrl+C (SIGINT) to the upload once
  300 `done` ledger lines are added): no summary (stopped by Ctrl+C, as expected). Last lines:
  ```
  progress: added 100, failed 0, 3.3 min
  progress: added 200, failed 0, 6.8 min
  progress: added 301, failed 0, 10.3 min
  interrupting (SIGINT) after 301 added, 10.3 min
  exit: SIGINT, 10.3 min, added this run (ledger): 301, failed: 0, interrupted on purpose
  ```
  Right after it, `state.mjs`: records 351 = ledger done 351 (PASS); 301 photos waiting for sync.
- Step 4 summary block (70.6 min):
  ```
  Skipped as unsupported:
    <source>/img_2299-animation_28506059893_o_54242520688_o.gif (GIF is not supported)
  Summary:
    Added: 1804
    Skipped as duplicates: 424
    Skipped as unsupported: 1
    Failed: 0
  ```
  No "Skipped as previously failed" or "Skipped as deleted" lines.
- Step 5 summary block (0.1 min):
  ```
  Summary:
    Added: 0
    Skipped as duplicates: 2228
    Skipped as unsupported: 1
    Failed: 0
  ```
- Step 6 (`state.mjs --s3`, after `npm run sync` added 2105 download copies and removed 0): records 2155,
  ledger (latest per MD5) `{ done: 2155 }`, `originals/` 2155, `thumb/` 2155, `medium/` 2155,
  `large/` 2155, `downloads/` 2155 (= public downloadable photos, extra 0, missing 0); 7/7 checks pass.

## Summary arithmetic

Use the step 4 summary (the run that finished the folder). Its "Skipped as duplicates" includes the
50 batch photos and every photo step 3 added before the interruption. A photo that failed in step 3
has a `failed` ledger line, so step 4 reports it under "Skipped as previously failed (rerun with
--retry-failed)", not under "Failed". "Skipped as deleted" appears only if a photo was deleted in the
admin tool. A line the summary does not print counts as 0.

| Quantity | Value |
| --- | --- |
| Total files in `<source>` (T) | 2229 |
| Added in step 4 (A) | 1804 |
| Skipped as duplicates in step 4 (D) | 424 (50 batch + 301 step 3 + 73 byte-identical copies) |
| Skipped as unsupported in step 4 (U) | 1 |
| Failed in step 4 (F) | 0 |
| Skipped as previously failed in step 4 (P) | 0 |
| Skipped as deleted in step 4 (I) | 0 |
| Added in step 3 before the interruption (A3) | 301 |
| Records in `data/photos-*.json` (R) | 2155 |

## Pass conditions

- T = A + D + U + F + P + I.
- R = 50 (batch) + A3 + A, and R equals the ledger `done` count (latest line per MD5) and the
  `originals/` object count.
- R equals the number of supported files in `<source>` (T - U); with F > 0 or P > 0, only after
  `--retry-failed` brings both to 0 (AC-10.1); record that run and add its `Added` to R. Byte-identical copies inside `<source>` share one MD5 and are skipped
  as duplicates; if any exist, R is lower by their number, and the Notes list them.
- Step 5 reports `Added: 0` (AC-10.2).
- Every unsupported file and every failure is listed by name in the summary (AC-10.1).

## Result

- Date run: 2026-12-23 (step 3 at 14:16, step 4 from 14:27 to 15:38, step 5 at 15:38, UTC).
- Outcome: **pass**.
  - T = 1804 + 424 + 1 + 0 + 0 + 0 = 2229.
  - R = 50 + 301 + 1804 = 2155 = ledger done = `originals/` objects.
  - R = T - U - 73 byte-identical copies = 2229 - 1 - 73 = 2155.
  - Step 5 added 0. The one unsupported file is listed by name; there were no failures, so no `--retry-failed` run.
- Notes:
  - The 73 extra copies (72 groups) are byte-identical files under different names in the Flickr
    export; they share one MD5, so each group became one photo.
  - Every new photo is downloadable by default (FR-8.2, AC-8.45), so 1624 of the 2155 public photos with GPS
    now have a public original with GPS (owner decision 2026-12-22).
  - `state.mjs` counted `NaN` objects for prefixes over 1000 keys (the CLI applies `--query` per page);
    fixed in `scripts/photos/lib.mjs` to count the listed keys.
