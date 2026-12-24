# FR-5 Data model and JSON output (P0)

> Priority: P0 · Milestone: M1 · Depends on: (none; every other FR depends on it) · Main directory: shared

**Requirements**

- `data/index.json`: years, photo id to year (photoYears), and the lists and counts of tags, cameras and lenses (computed by `buildIndex()` in shared; hidden photos are not counted), plus the featured tag settings (featuredTags, featuredLimit) merged in from data/config.json at build time, so the site does not need to read the config file.
- `data/photos-YYYY.json`: one file per year, sorted by date taken within the file.
- `data/photos-unknown.json`: photos without an EXIF date (`dateSource` `file`, no `year`), same format and order as a year file; absent when there are none (W4.91).
- `data/common-tags.json`: the owner's common tags, a JSON array of canonical, normalized tags without duplicates, stored sorted by name; validated by a zod schema in shared, with a `JsonDocument` that sorts it, so saving the same list twice gives the same bytes (W4.1).
- Every read and write goes through zod validation.
- Output has a fixed key order and array order so git diffs stay clean.

**Acceptance criteria**

- AC-5.1: With 5000 records, data/index.json and data/photos-\*.json together are at most 1 MB gzip-compressed (ledger and config not counted). Judged on typical synthetic data. A pessimistic data set (a 12-character Chinese title per photo, a 60-character Chinese description on 40%, 5 tags per photo from a pool of 300) measured about 1.06 MB; the owner accepted this without a mitigation, because the real library is about 2000 photos (about 0.47 MB for the same pessimistic data) and 5000 is only a safety margin.
- AC-5.2: A photo that was not changed produces an empty git diff after saving again.
- AC-5.3: Data that does not match the schema is refused with a clear error message.
- AC-5.4: With data that mixes values with and without time zone offsets, the sort order still matches the order of the local time strings, smallest first.
- AC-5.5: `commonTagsSchema` accepts an array of normalized tags without duplicates and rejects a non-array, an empty string, a tag that is not normalized (for example `Yahoo office`) and a duplicate, each with an error naming the problem; its `JsonDocument` writes the tags sorted by `compareStrings`, so a list given in any order serializes to the same bytes, and parse then serialize of a stored file is byte-identical.
- AC-5.6: `buildIndex` writes `undatedCount` and counts undated photos under no year: for photos spread over several years with `dateSource` exif, manual and file (one file-dated photo hidden), `years` counts only the public photos that have a `year`, `photoYears` maps each public file-dated photo to `"unknown"`, `undatedCount` is exactly the number of public file-dated photos, and no `undatedYears` is written; `galleryIndexSchema` accepts an index without `undatedCount` (as 0) and refuses a negative or non-integer `undatedCount`, and one whose number of `"unknown"` entries in `photoYears` differs from it, each with an error naming the problem. The photo schema refuses a record with `dateSource` `file` that has a `year` and a record with another `dateSource` that has none; the schema of `photos-unknown.json` refuses a record with a `year` and the schema of `photos-<YYYY>.json` one without (W4.6, changed in W4.91).
- AC-5.7: A one-off migration (the cli subcommand `migrate-undated`: `npm run start -w @gallery/cli -- migrate-undated`) moves every record with `dateSource` `file`, hidden or not, out of the year files into `data/photos-unknown.json` without its `year`, changes no other field (`original.key` included), deletes a year file left empty, rewrites index.json with `buildIndex`, makes no S3 or network call, and run a second time changes no byte; run on fixtures with dated and undated photos in two years (W4.91).
