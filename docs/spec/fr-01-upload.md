# FR-1 Upload command (P0)

> Priority: P0 · Milestone: M1 · Depends on: FR-2, FR-3, FR-4, FR-5, FR-6 · Main directory: cli

**Requirements**

- Command `npm run upload -- <folder>` scans the folder's files recursively.
- Flow: compute MD5, deduplicate against the ledger, read EXIF, generate resized images, upload to S3, write the gallery JSON, and write the ledger last.
- Options: `--dry-run` (only list the planned actions, write nothing); `--retry-failed` (rerun items whose status is failed); `--force` (reprocess the given files even when the ledger says done, reusing the existing S3 path and creating no duplicate objects); `--regen-thumbs` (only regenerate and upload resized images; `--ids <id,...>` picks photos, otherwise every photo in the folder); `--refresh-meta` (only reread EXIF and update read-only fields, never overwriting manually edited fields).
- At the end, print a summary: added, skipped as duplicates, skipped as unsupported, failed.
- Optional `--tags` sets tags at upload time (P1). They are written to the new photos' tags, converted to canonical names through the alias table.
- New photos get `uploadedAt` (upload time, ISO). The thumb size is also copied to the local `.cache/thumbs/<id>.webp` for the offline admin tool (FR-7 AC-7.8). After upload, `data/index.json` is recomputed with `buildIndex()`.

**Acceptance criteria**

- AC-1.1: After a run over 50 test photos, S3 has the originals and every size, the gallery JSON has 50 records, and the ledger has 50 entries with status done.
- AC-1.2: Running the same folder again adds 0 photos and skips 50 as duplicates, with no S3 upload call and no resizing.
- AC-1.3: `--dry-run` makes no S3 writes and changes no local data file, and lists what would be added and skipped.
- AC-1.4: Killing the program mid-upload and running it again completes the remaining photos; the final result equals one uninterrupted run, with no duplicate objects in S3.
- AC-1.5: A single failed photo does not stop the batch; it is recorded as failed and can be rerun with `--retry-failed`.
- AC-1.6: Unsupported formats (including video and GIF) are listed under "skipped as unsupported" with a warning and are not counted as failures.
- AC-1.7: Running --force, --regen-thumbs --ids and --refresh-meta once each: --force creates no new duplicate S3 objects; --regen-thumbs re-uploads resized images only for the given photos; --refresh-meta updates the read-only EXIF fields but does not change manually edited titles, tags and licenses.
