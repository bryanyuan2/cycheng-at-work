# Full upload summary check

Status: **template, not run**. Runbook step 17 in [README.md](README.md).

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

- Step 1 per-extension counts and total:
- Step 3 summary block (interrupted run; may be absent if Ctrl+C stopped before the summary) and the
  last log lines:
- Step 4 summary block, with the "Skipped as unsupported" and "Failed" lists (and the
  "Skipped as previously failed" and "Skipped as deleted" lines, if printed):
- Step 5 summary block:
- Step 6 record count, ledger status counts, `originals/` object count:

## Summary arithmetic

Use the step 4 summary (the run that finished the folder). Its "Skipped as duplicates" includes the
50 batch photos and every photo step 3 added before the interruption. A photo that failed in step 3
has a `failed` ledger line, so step 4 reports it under "Skipped as previously failed (rerun with
--retry-failed)", not under "Failed". "Skipped as deleted" appears only if a photo was deleted in the
admin tool. A line the summary does not print counts as 0.

| Quantity | Value |
| --- | --- |
| Total files in `<source>` (T) | |
| Added in step 4 (A) | |
| Skipped as duplicates in step 4 (D) | |
| Skipped as unsupported in step 4 (U) | |
| Failed in step 4 (F) | |
| Skipped as previously failed in step 4 (P) | |
| Skipped as deleted in step 4 (I) | |
| Added in step 3 before the interruption (A3) | |
| Records in `data/photos-*.json` (R) | |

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

- Date run:
- Outcome:
- Notes:
