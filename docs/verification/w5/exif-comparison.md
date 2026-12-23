# EXIF comparison of 50 sampled photos

Status: **template, not run**. Runbook step 23 in [README.md](README.md).

Covers: DoD C "50 photos sampled on the new site have dates taken, places and shooting summaries that
match the originals' EXIF"; real-library evidence for AC-4.2, AC-4.6, AC-4.9, AC-8.4 and AC-8.35.

## Procedure

Shortcut: `node scripts/photos/exif-check.mjs <source> --sample 50` does steps 1, 3 and 4 and prints the table rows; step 2 (the site check) stays manual.

1. Sample 50 public photo ids at random, spread over years, including some with GPS:

   ```sh
   node -e 'const fs=require("fs");const all=[];for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))for(const p of JSON.parse(fs.readFileSync("data/"+f,"utf8")))if(!p.hidden)all.push(p);for(const p of all.sort(()=>Math.random()-0.5).slice(0,50))console.log(p.id,p.original.name)'
   ```

2. For each id, open `<site-url><base>photo/<id>` on the deployed site and note the EXIF summary line
   (date), the shooting summary line, and the map marker (whether a map is shown).
3. Read the original with `exiftool` (from `<source>`, located by `original.name`):

   ```sh
   exiftool -n -s -DateTimeOriginal -CreateDate -OffsetTimeOriginal -FocalLength -FocalLengthIn35mmFormat \
     -FNumber -ExposureTime -ISO -ExposureCompensation -GPSLatitude -GPSLongitude "<source>/<file>"
   ```

4. Compare. Places are compared at 3 decimals (the gallery rounds coordinates); in this public record,
   write only "match" or "mismatch" for the place, never the coordinates themselves.

## Paste back

One row per photo. Values as the site shows them; "same" when they match the `exiftool` value after the
site's rounding rules (focal 1 decimal, aperture 1 decimal, shutter as `1/<n> s`, bias 1 decimal with
sign, omitted when 0).

| # | Photo id | Date | Place | Focal (35 mm) | Aperture | Shutter | ISO | Bias | Match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |
| 4 | | | | | | | | | |
| 5 | | | | | | | | | |
| 6 | | | | | | | | | |
| 7 | | | | | | | | | |
| 8 | | | | | | | | | |
| 9 | | | | | | | | | |
| 10 | | | | | | | | | |
| 11 | | | | | | | | | |
| 12 | | | | | | | | | |
| 13 | | | | | | | | | |
| 14 | | | | | | | | | |
| 15 | | | | | | | | | |
| 16 | | | | | | | | | |
| 17 | | | | | | | | | |
| 18 | | | | | | | | | |
| 19 | | | | | | | | | |
| 20 | | | | | | | | | |
| 21 | | | | | | | | | |
| 22 | | | | | | | | | |
| 23 | | | | | | | | | |
| 24 | | | | | | | | | |
| 25 | | | | | | | | | |
| 26 | | | | | | | | | |
| 27 | | | | | | | | | |
| 28 | | | | | | | | | |
| 29 | | | | | | | | | |
| 30 | | | | | | | | | |
| 31 | | | | | | | | | |
| 32 | | | | | | | | | |
| 33 | | | | | | | | | |
| 34 | | | | | | | | | |
| 35 | | | | | | | | | |
| 36 | | | | | | | | | |
| 37 | | | | | | | | | |
| 38 | | | | | | | | | |
| 39 | | | | | | | | | |
| 40 | | | | | | | | | |
| 41 | | | | | | | | | |
| 42 | | | | | | | | | |
| 43 | | | | | | | | | |
| 44 | | | | | | | | | |
| 45 | | | | | | | | | |
| 46 | | | | | | | | | |
| 47 | | | | | | | | | |
| 48 | | | | | | | | | |
| 49 | | | | | | | | | |
| 50 | | | | | | | | | |

Map screenshots, if taken, stay outside the repo; list file name and SHA-256 here.

## Pass conditions

- For all 50 photos the date taken, place (3 decimals, or "no place" on both sides) and every shooting
  value match the original's EXIF; a field missing in EXIF is also missing on the site.
- Any mismatch is explained in Notes (for example a manual date correction, `dateSource: manual`).

## Result

- Date run:
- Matches: __ / 50
- Notes:
