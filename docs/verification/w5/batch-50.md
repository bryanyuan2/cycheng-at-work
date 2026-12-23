# 50-photo test batch

Status: **run 2026-12-23, pass** (uploaded to S3; the batch data is not deployed until CloudFront exists). Runbook step 13 in [README.md](README.md).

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
exiftool -q -r -if '$ImageWidth < 2048 and $ImageHeight < 2048' -p '$FileName $ImageWidth x $ImageHeight' <batch>
```

Paste back (file names only, never the folder's absolute path):

Note: exiftool's `-if` has no `max()`; the earlier form of the last command matched nothing, so it
was replaced by the `and` form above. Names starting with `-` need `--` before the file list.

Source inventory (`<source>`, for context): 2229 files (2210 jpg, 18 png, 1 gif); 1687 with GPS;
252 without EXIF (the GIF included); 114 with the long side under 2048 px; 51 over 8 MB. No HEIC,
RAW or video.

| Check | Files |
| --- | --- |
| Count per extension | 47 jpg, 3 png (the 50 photos) + 1 gif; 161 MB |
| With GPS | 36 files |
| Without EXIF | 12 files, for example `dsc_0012_53450968046_o.jpg`, `image_53451052638_o.png`, `54949569353_90638852d7_o.jpg` |
| Smaller than 2048 px | 7 photos, for example `dsc_0012_53450968046_o.jpg` (1280 x 853), `-2012-09-23-84915_9240492842_o_54242716440_o.png` (695 x 800) |
| GIF (expected unsupported) | `img_2299-animation_28506059893_o_54242520688_o.gif` |
| Over 8 MB (for the restore drill) | 5 files |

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

  ```text
  Skipped as unsupported:
    img_2299-animation_28506059893_o_54242520688_o.gif (GIF is not supported)
  Summary:
    Would be added: 50
    Skipped as duplicates: 0
    Skipped as unsupported: 1
    Failed: 0
  ```

- First run summary block (with the "Skipped as unsupported" and "Failed" lists):

  ```text
  warning: skipped as unsupported: img_2299-animation_28506059893_o_54242520688_o.gif (GIF is not supported)
  Skipped as unsupported:
    img_2299-animation_28506059893_o_54242520688_o.gif (GIF is not supported)
  Summary:
    Added: 50
    Skipped as duplicates: 0
    Skipped as unsupported: 1
    Failed: 0
  ```

- Rerun summary block:

  ```text
  Summary:
    Added: 0
    Skipped as duplicates: 50
    Skipped as unsupported: 1
    Failed: 0
  ```

- Object count per prefix: `originals` 50 (storage class `GLACIER_IR` for all 50), `thumb` 50,
  `medium` 50, `large` 50, `downloads` 0 (copies are made by sync, runbook step 16); 179 MB in all.
  Sample `medium/` object: `Content-Type: image/webp`,
  `Cache-Control: public, max-age=31536000, immutable`.
- Ledger status counts, photo record count, set of licenses: `{"done":50}`, 50,
  `["by-nc-sa"]`. `data/` holds 11 `photos-<year>.json` files (2012 to 2026), `index.json` and
  `ledger.jsonl`; 108 KB.

## Pass conditions

- First run: `Added: 50`, `Failed: 0`; the GIF (and any video or RAW) listed under
  "Skipped as unsupported" and not counted as failed (AC-1.6).
- S3 holds 50 objects under each of `originals/`, `thumb/`, `medium/` and `large/`; the gallery JSON
  holds 50 records; the ledger has 50 `done` entries (AC-1.1).
- Rerun: `Added: 0`, `Skipped as duplicates: 50` (AC-1.2, AC-10.2).
- Every record's `license` is `by-nc-sa` (AC-14.1).

## Result

- Date run: 2026-12-23
- Outcome: pass. Every pass condition above holds (AC-1.1, AC-1.2, AC-1.6, AC-14.1; first batch of
  AC-10.2).
- Notes: uploaded with the least-privilege CLI role (an IAM Identity Center permission set carrying
  `packages/cli/aws/iam-policy.template.json`, no long-term keys). Public GPS in the records has at
  most 3 decimals (65 values with 3, 7 with 2). The data PR is held unmerged until the CloudFront
  distribution exists: a merge deploys the site, which needs `VITE_CDN_BASE_URL`.
