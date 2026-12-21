# W2 cli: upload command

> Wave: 2 · Suggested model: strong

## Goal

Implement `npm run upload`: scan, deduplicate, EXIF, resize, upload to S3, write JSON and the ledger. S3 is always mocked.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-01-upload.md`
- `docs/spec/fr-02-formats.md`
- `docs/spec/fr-03-dedup-ledger.md`
- `docs/spec/fr-04-exif.md`
- `docs/spec/fr-06-s3-cdn.md` (upload and paths)
- `docs/spec/fr-14-license.md` (default license written on upload)

## Editable directories

- `packages/cli/`
- `tests/fixtures/`

## Do not modify

- `packages/shared/` (stop and report if the contract has a problem)
- Files of the `sync` command (W4)

## Deliverables

- The `upload` command with every option (`--dry-run`, `--retry-failed`, `--force`, `--regen-thumbs --ids`, `--refresh-meta`, `--tags`)
- Format handling: JPEG, PNG, WebP, TIFF, HEIC (decoded with `heic-convert`); RAW, video and GIF warned about and skipped
- Write `uploadedAt`, copy thumb to `.cache/thumbs/<id>.webp`, recompute `index.json` with `buildIndex()` after upload
- Three resized sizes (no upscaling when the original is smaller), converted to sRGB, metadata removed
- EXIF extraction, GPS precision reduction, `dateSource`
- S3 upload (originals private), with the ledger written last
- S3 path reuse for AC-6.10: when neither `original.key` nor a ledger key exists, one lazy ListObjectsV2 of `originals/` per run builds an MD5 to key map, and a hit is reused (see `fr-06-s3-cdn.md`)
- Test image fixtures and the S3 mock
- The HEIC fixture and its sRGB reference for AC-2.2, with how they were generated documented in `tests/fixtures/README.md`. `heic-convert` returns pixels without the colour profile, so the pipeline must read the HEIC's `colr` profile separately and apply it before the sRGB conversion. If that is not possible in pure JS, stop and report instead of weakening AC-2.2

## Done criteria

Every AC below has a matching automated test that passes:

- AC-1.1 to AC-1.7
- AC-2.1, 2.2, 2.5, 2.6, 2.7
- AC-3.1 to AC-3.4 (including rerun after interruption)
- AC-4.1 to AC-4.3, AC-4.5 to AC-4.8 (AC-4.4 belongs to w1-shared)
- AC-6.1, 6.2, 6.6 (policy and header settings verified with mocks or configuration checks; real verification in w5-verify)
- AC-6.4, AC-6.8, AC-6.9, AC-6.10
- AC-14.1

## Out of scope

- `sync` and download copies (W4)
- Real AWS (used only in W5)
- RAW decoding, RAW plus JPEG pairs and `companion` (P2; their ACs are listed as deferred in `fr-02-formats.md`)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
