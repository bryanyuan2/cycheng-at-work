# NFR pass

Status: **in progress**: sections 1, 2, 3 and 5 pass; section 4 (browser matrix) waits for the device checks of runbook step 22.

Covers: `docs/spec/nfr.md` performance, security and privacy, compatibility rows; AC-8.2 timing.

## 1. JSON size

Limit (nfr.md): 5000 records of JSON at most 1 MB compressed. For about 2000 photos, scale the limit
(1 MB x records / 5000) or simply check the total is far below 1 MB.

```sh
for f in data/index.json data/photos-*.json; do printf '%s raw=%s gzip=%s\n' "$f" "$(wc -c < "$f")" "$(gzip -9c "$f" | wc -c)"; done
cat data/index.json data/photos-*.json | gzip -9c | wc -c
```

Paste back: one line per file and the compressed total.

| File | Raw bytes | Gzip bytes |
| --- | --- | --- |
| `index.json` | 105241 | 45918 |
| `photos-2012.json` | 113470 | 7530 |
| `photos-2013.json` | 24235 | 2183 |
| `photos-2014.json` | 14380 | 1558 |
| `photos-2015.json` | 412712 | 28196 |
| `photos-2016.json` | 170221 | 11456 |
| `photos-2017.json` | 90066 | 6339 |
| `photos-2018.json` | 404068 | 24204 |
| `photos-2019.json` | 199571 | 13358 |
| `photos-2020.json` | 59936 | 4635 |
| `photos-2021.json` | 121404 | 8241 |
| `photos-2022.json` | 83393 | 5923 |
| `photos-2023.json` | 154745 | 10219 |
| `photos-2024.json` | 147670 | 9480 |
| `photos-2025.json` | 112623 | 8166 |
| `photos-2026.json` | 288097 | 21835 |
| Total (one gzip stream) | 2501832 | 200413 |

Pass condition: the compressed total is at most 1 MB scaled to the record count (and at most 1 MB).

Result: pass, 2026-12-24, 2155 records: 200413 bytes compressed, against a scaled limit of
1000000 x 2155 / 5000 = 431000 bytes (46%).

## 2. Resized images carry no EXIF

```sh
CDN=https://<distribution-domain>; tmp=$(mktemp -d)
for size in thumb medium large; do curl -sS -o "$tmp/$size.webp" "$CDN/$size/<id>.webp"; exiftool -a -G1 -s "$tmp/$size.webp" | grep -vE '^\[(ExifTool|System|File|RIFF|Composite)\]'; done
```

Use a photo with GPS and camera EXIF for `<id>`.

Paste back: the filtered output of each (expected empty), and the photo id.

Pass condition: no EXIF, GPS, XMP or IPTC group in any of the three.

Result: pass, 2026-12-23. Photo `2cf2aaa283e0f6c62df5029a63fac8fb` (original has GPS and camera EXIF,
Apple iPhone 6s). Filtered output of thumb (15978 bytes), medium (73168 bytes) and large (187552 bytes):
empty for all three.

## 3. Public GPS has at most 3 decimals

```sh
node -e 'const fs=require("fs");let bad=0,n=0;const dec=v=>(String(v).split(".")[1]||"").length;for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))for(const p of JSON.parse(fs.readFileSync("data/"+f,"utf8")))for(const g of [p.geo,p.geoOverride])if(g){n++;if(dec(g.lat)>3||dec(g.lng)>3)bad++}console.log({withGeo:n,moreThan3Decimals:bad})'
```

Paste back: the output object (counts only).

Pass condition: `moreThan3Decimals` is 0.

Result: pass, 2026-12-24: `{"withGeo":1624,"moreThan3Decimals":0}`.

## 4. Browser matrix

From [done-criteria.md](done-criteria.md#ac-86-browsers-and-devices) (AC-8.6). Compatibility target:
the latest two major versions of Chrome, Safari, Firefox and Edge.

Paste back: the versions tested.

Pass condition: the AC-8.6 table passes for each browser.

## 5. Filter timing

From [done-criteria.md](done-criteria.md#npm-run-e2e-on-main): `e2e/site/perf.spec.ts` run with `CI`
unset (AC-8.2, p95 under 200 ms over 20 filter changes with 5000 photos).

Paste back: the spec's result line and the p95 it logs, if any.

Pass condition: the perf spec ran (not skipped) and passed.

Result: pass, 2026-12-24: `AC-8.2 p95 filter update: 17.9 ms (5000 photos, 20 changes)`, spec
passed (see [done-criteria.md](done-criteria.md#npm-run-e2e-on-main)).

## Result

- Date run: 2026-12-23 (section 2), 2026-12-24 (sections 1, 3, 5).
- Outcome per section (1 to 5): pass, pass, pass, pending (step 22), pass.
- Notes:
