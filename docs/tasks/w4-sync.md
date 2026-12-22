# W4 sync: incremental sync and original download copies

> Wave: 4 · Suggested model: strong

## Goal

Implement `npm run sync` and the copying and removal of download copies. This is the easiest part to get wrong, so write the tests first.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-15-sync.md`
- `docs/spec/fr-08-2-original-download.md`
- `docs/spec/fr-06-s3-cdn.md` (downloads path and caching)

## Editable directories

- `packages/cli/src/sync/` (sync code; same layout as packages/cli/src/upload/)
- `packages/cli/src/index.ts` (only to register the sync and sync-downloads commands in main; the root package.json scripts already call them)
- `packages/cli/test/` (sync tests, *.test.ts)
- `packages/site/src/features/download/` (including DownloadSlot.tsx)
- `packages/site/test/download/` (download slot tests)
- `locales/` (additions only under the `download.` prefix)

## Do not modify

- `packages/shared/`

## Deliverables

- `sync` and `sync-downloads`, with `--dry-run`
- State snapshot comparison, desired state decisions, confirmation before deletion
- Copying and removing in `downloads/`, with `Content-Disposition` and the 5-minute cache:
  - `CopyObject` from `originals/` to `downloadKey(original.key)` with `MetadataDirective: "REPLACE"`, `ContentDisposition: attachment; filename="<ASCII fallback>"; filename*=UTF-8''<RFC 5987 encoded original.name>`, `CacheControl: public, max-age=300` and the original's `ContentType`. A test with `aws-sdk-client-mock` asserts exactly these inputs. Build the Content-Disposition helper locally in `packages/cli/src/sync/` (it is not in `shared`). The `CopyObject` 5 GB limit is acceptable for photos.
- Deleted photos (`ignored`): S3 keys come from the ledger entry (`key` for the original) and `derivativeKey(size, id)` for resized images; `SyncState` stores only booleans, so no contract change is needed.
- Deletion confirmation: y/N prompt per batch of at most 100 keys, `--yes` skips it, no TTY and no `--yes` means no deletes and a non-zero exit (FR-15). Inject the `confirm` function so tests need no TTY.
- Missing snapshot: full comparison of `downloads/` against the desired set, plus the remaining S3 objects of `ignored` ledger entries (FR-15, AC-15.6).
- Interruption tests (AC-15.4, 15.12): a mock S3 client that throws on the Nth command, then a second run against the same mock state.
- The "Download original" button on the single photo page: format is `original.ext` upper-cased (`JPG`), size is `original.bytes` in MB with one decimal through `Intl.NumberFormat` (`7.2 MB`), link is `<VITE_CDN_BASE_URL>/<downloadKey(original.key)>` with the `download` attribute. Hidden photos are not in the site data, so the AC-8.28 UI test gives a `hidden: true` photo directly to the slot.
- Locale keys: add only under the top-level `download.` prefix (the existing `admin.download.*` keys belong to the admin tool; do not touch them).
- Configuration checks for AC-6.5, 6.7, 8.25 to 8.27: CORS stays off in v1 (`fr-06-s3-cdn.md`), so assert that no CORS configuration exists in `packages/cli/aws/` and that the site never `fetch`es CDN URLs; do not invent CORS settings.

## Done criteria

Every AC below has a matching automated test that passes:

- AC-15.1 to AC-15.12
- AC-8.23, 8.24, 8.28
- AC-8.25, 8.26, 8.27, AC-6.5, AC-6.7 (verified with mocks and configuration checks: S3 metadata, Content-Disposition, cache and CORS settings; real verification in w5-verify)

## Out of scope

- Real CloudFront verification (W5)
- Download traffic monitoring with AWS Budgets (AWS side, w5-verify, AC-6.3)
- The second download button for RAW files (P2)

## Checklist

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories" (plus this task file)

## Result

### Done criteria

- [x] AC-15.1 to AC-15.12
- [x] AC-8.23, 8.24, 8.28
- [x] AC-8.25, 8.26, 8.27, 6.5, 6.7: mock and configuration checks only; real checks stay in w5-verify

### AC to test mapping

| AC | Test file | Tests |
|---|---|---|
| AC-15.1 | packages/cli/test/sync.test.ts | tags of 30 photos changed: "nothing to sync", zero S3 commands, snapshot unchanged |
| AC-15.2 | packages/cli/test/sync.test.ts | 30 made downloadable: 30 copies, "processed: 30 photos", every S3 key touched belongs to those 30 |
| AC-15.3 | packages/cli/test/sync.test.ts | 5 turned back: no delete on "no" (exit non-zero), 5 deletes after one "yes" prompt, `--yes` skips the prompt |
| AC-15.4 | packages/cli/test/sync.test.ts | failure injected on every command N of a mixed run (copies, copy removal, deleted photo); rerun gives the reference bucket, snapshot, copy and delete lists |
| AC-15.5 | packages/cli/test/sync.test.ts | dry run with and without a snapshot: same added/removed as the real run, data/ unchanged, no Copy/Delete |
| AC-15.6 | packages/cli/test/sync.test.ts | no snapshot: lists downloads/, copies only missing copies, deletes stray copy and remaining objects of ignored entries only after confirmation |
| AC-15.7 | packages/cli/test/sync.test.ts | failing run keeps the old snapshot bytes; successful run writes the post-sync state |
| AC-15.8 | packages/cli/test/sync.test.ts | reversed arrays, reversed keys, other indentation: "nothing to sync" |
| AC-15.9 | packages/cli/test/sync.test.ts | on, sync, off, sync: downloads/ empty |
| AC-15.10 | packages/cli/test/sync.test.ts | unhide recreates the copy; hide deletes only the download copy |
| AC-15.11 | packages/cli/test/sync.test.ts, sync-config.test.ts | 3 deleted photos listed and deleted after yes; "no" and no-TTY send no delete and exit non-zero; batches of at most 100 keys; sync-downloads removes a deleted photo's download copy at once and leaves the rest to sync; y/N parsing |
| AC-15.12 | packages/cli/test/sync.test.ts | 5th delete fails; rerun deletes the rest, no key deleted twice; ledger still ignored; upload of the same bytes is skipped as ignored |
| AC-8.23 | packages/site/test/download/download.test.tsx | wall and photo page URLs: only thumb/medium/large, one downloads/ link on a downloadable photo page, nothing with originals/, no CDN fetch |
| AC-8.24 | packages/site/test/download/download.test.tsx | slot in zh-TW and en: JPG, 7.2 MB, href `<CDN>/downloads/...`, `download` attribute; HEIC 12.3 MB; no button when not downloadable; photo page in both languages |
| AC-8.28 | download.test.tsx, sync.test.ts | hidden slot renders nothing; sync removes or never creates a hidden photo's copy |
| AC-8.25 | sync.test.ts, sync-config.test.ts | exact CopyObject input (REPLACE, attachment Content-Disposition with RFC 5987 name, max-age=300, original ContentType); copy has the original's bytes |
| AC-8.26 | sync.test.ts, sync-config.test.ts | bucket policy template grants downloads/ and never originals/; non-downloadable photos get no copy |
| AC-8.27 | sync.test.ts, sync-config.test.ts | sync-downloads: 30 on gives 30 copies with max-age=300, off removes them |
| AC-6.5 | packages/cli/test/sync.test.ts | downloads/ holds exactly the downloadable, visible photos |
| AC-6.7 | sync-config.test.ts, download.test.tsx | no CORS configuration in packages/cli/aws/; no site source fetches CDN URLs |

### Verify (`npm run verify -- --task w4-sync`)

| step | result |
|---|---|
| typecheck | PASS |
| lint | PASS |
| test | PASS (56 files, 405 tests) |
| locales | PASS |
| ac-coverage | PASS |

### Files changed

- `packages/cli/src/sync/` (new): `sync.ts` (runSync, snapshot and full comparison, batched confirmation), `plan.ts` (states and decisions), `store.ts` (Head, List, CopyObject, DeleteObject), `content-disposition.ts`, `args.ts`, `report.ts`, `confirm.ts`
- `packages/cli/src/index.ts`: `sync` and `sync-downloads` commands
- `packages/cli/test/sync.test.ts`, `packages/cli/test/sync-config.test.ts`, `packages/cli/test/helpers/sync-fixtures.ts`
- `packages/site/src/features/download/DownloadSlot.tsx`, `packages/site/test/download/download.test.tsx`
- `locales/en.json`, `locales/zh-TW.json`: `download.button`, `download.details`

### Decisions to confirm

- Deleted photos stay in the snapshot as `{ ignored: true }` after their S3 deletion finished (instead of being dropped). Dropping them would make "deleted and already cleaned" indistinguishable from "uploaded and deleted before ever being synced" without extra S3 calls.
- A photo missing from the snapshot counts as "never synced" (not downloadable, not hidden, not ignored).
- Rerun safety comes from a HeadObject check on every key of a changed photo before copying or deleting (the snapshot is written only at the end). This needs `s3:ListBucket` for the sync credentials so a missing key answers 404, not 403.
- `sync-downloads` only adds and removes download copies (including the copy of a newly deleted photo, in both snapshot and full mode); the original and resized images of deleted photos are removed only by `sync`. The snapshot then keeps that photo as not ignored with `downloadable: false`, so the next `sync` still deletes the rest.
- Copies run before deletes; when a delete batch is declined (or there is no TTY and no `--yes`), the copies already made stay, the snapshot is not written and the exit code is 1.
- Sizes use decimal megabytes (10^6 bytes).
- The button has no icon: the ui package has no download icon and the site may not define its own (AC-12.8).

### Not done here

- Real AWS checks of AC-8.25, 8.26, 8.27, 6.5 and 6.7 (MD5 of the downloaded file, 403/404 responses, CloudFront cache expiry, browser console): w5-verify.
