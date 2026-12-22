# FR-15 Incremental sync from state snapshots (P0)

> Priority: P0 · Milestone: M4 · Depends on: FR-5, FR-6 (the downloads path and download copies are defined in FR-8.2; FR-8.2 does not depend back on this file) · Main directory: cli

> Scope note: "ignored deletes from S3" is P0; "syncing download copies" (AC-15.2, 15.3, 15.9, 15.10) is P1 together with FR-8.2, and these ACs move with FR-8.2 if it is postponed.

Syncing edits to S3 processes only the photos that differ from the "state snapshot of the last successful sync", never redoing every photo.

**Requirements**

- A sync command `npm run sync` applies the parts of the edits that affect S3 (for example adding and removing download copies of originals, FR-8.2). `npm run sync-downloads` is one of its sub-steps.
- The scope of a sync is the "state snapshot of the last successful sync": the snapshot records each photo's synced downloadable, hidden and ignored state (in `data/.sync-state.json`, committed to git). It compares the snapshot with the `photos-YYYY.json` files and ledger in the current working tree and processes only photos whose state differs. The snapshot is independent of commits, so uncommitted changes are compared too; when a photo is made downloadable, synced and then turned back, its download copy is still removed correctly.
- The comparison is at the data level: both versions of the JSON are read and compared field by field by photo id, not line by line, so reordering, format changes or tag order changes never trigger a sync.
- Sync decides by the desired state "a download copy should exist": `downloadable` is true, and the photo is not `hidden`, not `ignored` and not deleted. S3 actions are triggered only when the snapshot and the current state differ. From "should not exist" to "should exist" (including unhiding), the download copy is created; from "should exist" to "should not exist", the download copy is removed (after the owner confirms). Hiding only removes the download copy; originals and resized images are never deleted because of hiding. Only when a photo is deleted (`ignored`) are its original, resized images and download copy deleted, after the owner confirms batch by batch. After deletion the ledger stays `ignored`, so uploading the same file again is not reprocessed (unless the owner explicitly uses `--force`). The snapshot keeps the ids of deleted photos (status ignored) until their S3 deletion has finished. Changes to title, description, tags, license or place correction need only a git commit and trigger no S3 action.
- Sync never re-uploads originals, regenerates resized images or rereads EXIF; those happen only in the upload command, or with `npm run upload -- --regen-thumbs --ids <id,...>`.
- `--dry-run` lists the files to be added and removed and changes no S3 or local file.
- Only after the whole sync succeeds is the snapshot in `data/.sync-state.json` updated to the post-sync state; on failure it is not updated, and a rerun is safe (repeated runs give the same result).
- When there is no snapshot (first run or a lost snapshot file), sync falls back to a full comparison: it lists the actual contents of `downloads/` in S3 and compares them with the desired set from the JSON, and for each ledger entry with status `ignored` it checks whether its original (ledger `key`), resized images (`derivativeKey(size, id)`) or download copy still exist. It never re-uploads files that already exist; missing download copies are created, and any deletes need the same confirmation as a normal run.
- Deletion confirmation: deletes are listed and confirmed with an interactive y/N prompt per batch of at most 100 keys; `--yes` skips the prompts; without a TTY and without `--yes`, sync deletes nothing and exits with a non-zero code. The S3 keys of a deleted photo come from its ledger entry (`key` for the original) and `derivativeKey(size, id)` for resized images.
- Coexistence with FR-3: upload deduplication still relies on the ledger's MD5, while the scope of sync relies on the state snapshot. At the end, sync prints a summary: added, removed, skipped.

**Acceptance criteria**

- AC-15.1: After batch-changing the tags of 30 photos in the admin tool, saving and running sync, it prints "nothing to sync", with no S3 writes or deletes.
- AC-15.2: After making 30 photos downloadable, saving and running sync, only those 30 are copied; the run log shows 30 processed and no S3 calls for other photos.
- AC-15.3: After turning 5 of them back to not downloadable and syncing, only those 5 download copies are removed, and only after the y/N prompt is answered yes (or `--yes` is given).
- AC-15.4: When the S3 client fails on the Nth command and sync is run again against the same S3 state, the rerun completes the rest, with the same final S3 state and snapshot as one uninterrupted run and no object copied twice or missed.
- AC-15.5: The list printed by `--dry-run` matches the real run's result, and no file is changed.
- AC-15.6: Without a snapshot, sync falls back to a full comparison: it lists `downloads/` and the remaining S3 objects of `ignored` ledger entries, creates only the missing download copies (no copy for objects that already exist), and deletes only after confirmation.
- AC-15.7: After a successful sync, `data/.sync-state.json` is the post-sync state snapshot; on failure it keeps its old value.
- AC-15.8: After the JSON is reordered or its formatting changes (same content), sync prints "nothing to sync".
- AC-15.9: After making a photo downloadable and syncing, then turning it back and syncing (with no commit in between), downloads/ keeps no copy of that photo.
- AC-15.10: After unhiding a hidden, downloadable photo and syncing, its download copy is recreated; hiding a photo never deletes its original or resized images.
- AC-15.11: After deleting 3 photos (ignored), saving and running sync, it lists the originals, resized images and download copies to be deleted, and deletes only after the y/N prompt is answered yes (or `--yes` is given); answering no, or running without a TTY and without `--yes`, sends no S3 delete and exits non-zero.
- AC-15.12: After an interruption during deletion (the S3 client fails on the Nth delete), a rerun completes the remaining deletes without deleting anything twice; afterwards the ledger is still `ignored`, and uploading the same file again is skipped.
