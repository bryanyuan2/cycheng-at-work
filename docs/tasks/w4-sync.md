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
- AC-8.25, 8.26, 8.27, 6.5, 6.7 (verified with mocks and configuration checks: S3 metadata, Content-Disposition, cache and CORS settings; real verification in w5-verify)

## Out of scope

- Real CloudFront verification (W5)
- Download traffic monitoring with AWS Budgets (AWS side, w5-verify, AC-6.3)
- The second download button for RAW files (P2)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
