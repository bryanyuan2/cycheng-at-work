# Data model

## Photo record (each entry in photos-YYYY.json or photos-unknown.json)

| Field | Type | Editable | Description |
| --- | --- | --- | --- |
| id | string (32 hex characters) | No | MD5 of the original |
| takenAt | string | Yes (manual) | ISO format, may carry a time zone offset |
| year | integer | No | Year in local time; omitted when `dateSource` is `file` (W4.91) |
| dateSource | exif, file, manual | No | Where the time came from |
| width, height | integer | No | Size after rotation |
| exif | object (camera, lens, focalLength, focalLength35, fNumber, exposureTime, iso, exposureBias) | No | Reduced EXIF; every field optional (FR-4) |
| geo | object (lat, lng) | No | Coordinates from EXIF, already reduced in precision |
| geoOverride | object (lat, lng) | Yes | Place corrected by the owner; shown in preference to geo; omitted when not corrected |
| original | object (name, ext, mime, bytes, key) | No | Original file info; name is the original file name |
| companion | object | No | The other file of a RAW plus JPEG pair |
| source | direct, heic-convert, raw-preview | No | Where the resized images came from |
| sizes | object | No | Width and height of each size |
| title, description | string | Yes | Title and description |
| tags | string array | Yes | Tags |
| hidden | boolean | Yes | Whether the photo is not public |
| uploadedAt | string | No | Upload time (ISO), used for "recently added" sorting (P1) |
| downloadable | boolean | Yes | Whether the original can be downloaded; true for every new upload since W4.1 (P1) |
| license | by, by-sa, by-nc, by-nc-sa, by-nd, by-nc-nd, cc0, arr | Yes | Creative Commons license; set to defaultLicense (default by-nc-sa) on upload; can be changed per photo |

## Ledger (each line of ledger.jsonl)

| Field | Description |
| --- | --- |
| md5 | MD5 of the original |
| file | File name (no absolute path) |
| bytes | File size |
| key | S3 path of the original (a copy of the photo record's original.key; original.key is authoritative) |
| status | done, failed, ignored |
| at | ISO time |
| v | Format version |
| error | Failure reason (optional) |

## S3 paths

| Content | Path | Access |
| --- | --- | --- |
| Original | originals/YYYY/MM/MD5.ext | Private |
| Small image | thumb/MD5.webp | Public (through the CDN) |
| Medium image | medium/MD5.webp | Public (through the CDN) |
| Large image | large/MD5.webp | Public (through the CDN) |
| Downloadable copy of the original | downloads/YYYY/MM/MD5.ext | Public (through the CDN), only for photos whose downloadable is true |

## Site settings and aliases

Site settings and tag aliases are maintained by the owner and shared by the admin tool and the public site. Their format is validated by the zod schemas of the shared package.

Further definitions:

- data/index.json is the summary file: years (year and count, dated photos only), photoYears (photo id to year, or `"unknown"` for an undated photo), undatedCount, tags, cameras, lenses (name and count), featuredTags, featuredLimit. Hidden photos are not counted anywhere.
- Undated photos (W4.91, owner request 2026-12-24, replacing W4.6's `undatedYears`): a photo whose `dateSource` is `file` has no date in its EXIF, so its `takenAt` is only the file's modification time (often the day it was downloaded from Flickr) and says nothing about when it was taken. Such a photo has no `year`, is stored in `data/photos-unknown.json` (same format as a year file, sorted the same way) and is never counted under any year. `takenAt` is kept as stored but is not shown and not used to pick a year. When the owner sets its date in the admin tool, `dateSource` becomes `manual`, `year` is set from the new date and the record moves to that year's file; clearing the date sends it back to `photos-unknown.json` as `file` (AC-7.23). The S3 paths (`original.key`, `originals/YYYY/MM/` from the file time on first upload) never change.
- undatedCount (W4.91): the number of public photos in `data/photos-unknown.json`; 0 when there are none. An index.json without it parses as 0. `undatedYears` is no longer written.
- sizes: the actual output pixels (width, height) of thumb, medium and large; when the original is smaller, the original size.
- companion: the other file of a RAW plus JPEG pair, with file name, extension, byte count and S3 path; it shares the photo id of the main file. RAW support is P2, so v1 never writes companion or source raw-preview; the fields stay in the schema for later.
- An unset title is an empty string; the site then shows the photo id instead (AC-8.49): the first 8 characters on the gallery wall (hover text and thumbnail alt text), the full 32-character id on the single photo page (heading, image alt text, copy link and JSON-LD name). The share preview (AC-8.12) keeps using the date taken.
- data/aliases.json is an object: keys are canonical tags, values are arrays of alias strings.
- A corrected place is written to geoOverride (lat, lng). Display prefers geoOverride; the geo from EXIF stays unchanged.
- original.key is the only authoritative source of the original's S3 path. It is written on first upload and never changes; the ledger's key is only a copy.
- data/index.json is computed by `buildIndex()` in shared: recomputed and written by upload and when the admin tool saves, and validated again before the site build. Hidden photos are not counted in photoYears or any count; the public build output contains no hidden photo data.
- data/.sync-state.json (committed to git): `{ v, photos: { <id>: { downloadable, hidden, ignored } } }`, the state of each photo after the last successful sync. A deleted (ignored) photo keeps its id until its S3 deletion has finished. Its format is validated by a zod schema in shared.

| File | Field | Type | Description |
| --- | --- | --- | --- |
| data/config.json | featuredTags | string array | Featured tags, in array order. Defined by the owner later; when empty, the featuredLimit most used tags. Since the owner decision of 2026-12-25 the site's tag chips ignore it (usage order, FR-8.1) |
| data/config.json | featuredLimit | integer | Maximum number of featured tags; default 8. Since the owner decision of 2026-12-25 the site's tag chips ignore it (FR-8.1) |
| data/aliases.json | canonical tag | string array | Lookup table: keys are canonical tags, values are alias lists. On upload and on save in the admin tool, aliases are turned into canonical tags. The initial list comes from the owner |
| data/config.json | defaultLicense | license code | Default license of newly uploaded photos; default by-nc-sa; a change affects only later uploads |
| data/config.json | creatorName, creatorUrl | string | Author name for attribution and an optional link |
| data/common-tags.json | (whole file) | string array | The owner's common tags (UI: 常用標籤 / Common tags): canonical, normalized tags, no duplicates, stored sorted by name (`compareStrings`). Maintained in the admin tool and written on save; read by the admin tool and validated by `scripts/validate-data.mjs`; the site does not use it (W4.7). A missing file means an empty list. A tag may be listed before any photo uses it |

The view counts exported each day are not in `data/`: `counts.json` and `daily-YYYY.json` are on the branch `stats`, and the build publishes `data/stats.json` from them (FR-17). Their schemas are in shared.

A single photo's link uses the full 32-character MD5 as its id, never shortened.
