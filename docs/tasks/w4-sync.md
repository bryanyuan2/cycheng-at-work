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

- `packages/cli/sync/`
- `packages/site/src/features/download/` (including `DownloadSlot.tsx`)
- The targets of the `sync` and `sync-downloads` scripts in the root `package.json`
- `locales/` (additions only under the `download.` prefix)

## Do not modify

- `packages/shared/`

## Deliverables

- `sync` and `sync-downloads`, with `--dry-run`
- State snapshot comparison, desired state decisions, confirmation before deletion
- Copying and removing in `downloads/`, with `Content-Disposition` and the 5-minute cache
- The "Download original" button on the single photo page, with format and file size

## Done criteria

Every AC below has a matching automated test that passes:

- AC-15.1 to AC-15.12
- AC-8.23, 8.24, 8.28
- AC-8.25, 8.26, 8.27, 6.5, 6.7 (verified with mocks and configuration checks: S3 metadata, Content-Disposition, cache and CORS settings; real verification in w5-verify)

## Out of scope

- Real CloudFront verification (W5)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
