# FR-5 Data model and JSON output (P0)

> Priority: P0 · Milestone: M1 · Depends on: (none; every other FR depends on it) · Main directory: shared

**Requirements**

- `data/index.json`: years, photo id to year (photoYears), and the lists and counts of tags, cameras and lenses (computed by `buildIndex()` in shared; hidden photos are not counted), plus the featured tag settings (featuredTags, featuredLimit) merged in from data/config.json at build time, so the site does not need to read the config file.
- `data/photos-YYYY.json`: one file per year, sorted by date taken within the file.
- Every read and write goes through zod validation.
- Output has a fixed key order and array order so git diffs stay clean.

**Acceptance criteria**

- AC-5.1: With 5000 records, data/index.json and data/photos-\*.json together are at most 1 MB gzip-compressed (ledger and config not counted).
- AC-5.2: A photo that was not changed produces an empty git diff after saving again.
- AC-5.3: Data that does not match the schema is refused with a clear error message.
- AC-5.4: With data that mixes values with and without time zone offsets, the sort order still matches the order of the local time strings, smallest first.
