# 50-photo test batch

Status: **template, not run**. Runbook step 13 in [README.md](README.md).

Covers: M5 "the real 50-photo test batch succeeds"; first batch of AC-10.2; real-run evidence for
AC-1.1, AC-1.2, AC-1.6 and AC-14.1.

## Prerequisites

- Runbook phases 1 and 2 done; `.env` holds `GALLERY_S3_BUCKET`, `AWS_REGION`, `AWS_PROFILE`.
- `data/config.json` exists (runbook step 11) on `task/w5-verify`.

## Build the batch folder

Copy (never move) 50 photos from `<source>` into a new folder `<batch>`, chosen so that:

- every format the source actually holds is present (JPEG, PNG, and HEIC if the source has any);
- at least one GIF is included (it must end up under "skipped as unsupported"; it is not one of the 50);
- at least one photo has GPS, one has no EXIF, and one is smaller than 2048 px on its long side.

Inventory commands:

```sh
find <batch> -type f | sed 's/.*\.//' | tr 'A-Z' 'a-z' | sort | uniq -c
exiftool -q -r -if '$GPSLatitude' -p '$FileName' <batch>          # with GPS
exiftool -q -r -if 'not $DateTimeOriginal and not $Make' -p '$FileName' <batch>   # without EXIF
exiftool -q -r -if 'max($ImageWidth,$ImageHeight) < 2048' -p '$FileName $ImageWidth x $ImageHeight' <batch>
```

Paste back (file names only, never the folder's absolute path):

| Check | Files |
| --- | --- |
| Count per extension | |
| With GPS | |
| Without EXIF | |
| Smaller than 2048 px | |
| GIF (expected unsupported) | |

## Runs

```sh
npm run upload -- <batch> --dry-run
npm run upload -- <batch>
npm run upload -- <batch>                 # rerun
aws s3 ls s3://<bucket>/ --recursive --profile <cli-profile> | awk '{print $4}' | cut -d/ -f1 | sort | uniq -c
# Ledger status per MD5 (append-only; the last line of each MD5 wins)
node -e 'const fs=require("fs");const L=new Map();for(const l of fs.readFileSync("data/ledger.jsonl","utf8").split("\n").filter(Boolean)){const e=JSON.parse(l);L.set(e.md5,e)}const c={};for(const e of L.values())c[e.status]=(c[e.status]||0)+1;console.log(c)'
node -e 'const fs=require("fs");let n=0;for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))n+=JSON.parse(fs.readFileSync("data/"+f,"utf8")).length;console.log(n)'
node -e 'const fs=require("fs");const s=new Set();for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))for(const p of JSON.parse(fs.readFileSync("data/"+f,"utf8")))s.add(p.license);console.log([...s])'
```

Paste back (paths redacted to `<batch>/<file>`):

- Dry-run summary block:
- First run summary block (with the "Skipped as unsupported" and "Failed" lists):
- Rerun summary block:
- Object count per prefix (`originals`, `thumb`, `medium`, `large`):
- Ledger status counts, photo record count, set of licenses:

## Pass conditions

- First run: `Added: 50`, `Failed: 0`; the GIF (and any video or RAW) listed under
  "Skipped as unsupported" and not counted as failed (AC-1.6).
- S3 holds 50 objects under each of `originals/`, `thumb/`, `medium/` and `large/`; the gallery JSON
  holds 50 records; the ledger has 50 `done` entries (AC-1.1).
- Rerun: `Added: 0`, `Skipped as duplicates: 50` (AC-1.2, AC-10.2).
- Every record's `license` is `by-nc-sa` (AC-14.1).

## Result

- Date run:
- Outcome:
- Notes:
