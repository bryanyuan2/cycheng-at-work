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

- [x] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories": everything is in `packages/cli/` and `tests/fixtures/`, except the root `package-lock.json` (new cli dependencies) and this task file
- [x] Done criteria: every auto AC below has a passing test

## Result

### AC to test mapping (all in `packages/cli/test/`)

| AC | Test file | Notes |
|---|---|---|
| AC-1.1 | upload.test.ts | 50 photos: 50 originals + 150 sizes, 50 records, 50 done entries; index.json via buildIndex |
| AC-1.2 | upload.test.ts | second run: 0 puts, `renderDerivatives` never called, data/ byte-identical |
| AC-1.3 | upload.test.ts | no S3 call of any kind, data/ and .cache/ unchanged, lists would-add and skipped |
| AC-1.4 | crash.test.ts | real child process SIGKILLed before S3 put #2, #9, #15, #21; rerun equals an uninterrupted run |
| AC-1.5 | upload.test.ts | failing S3 put and a corrupt file; `--retry-failed` reuses the failed entry's key |
| AC-1.6 | upload.test.ts | .mov, .mp4, .gif, .txt: warning, unsupported, 0 failed |
| AC-1.7 | upload.test.ts | `--force` (same key set), `--regen-thumbs --ids` (3 puts, given id only), `--refresh-meta` (edits kept) |
| AC-2.1 | formats.test.ts | JPEG, PNG, WebP, TIFF with orientation 6; large and small originals; HEIC fixture |
| AC-2.2 | formats.test.ts | mean CIE76 dE 0.65 (limit 5); the same pixels without the profile exceed 5 |
| AC-2.5 | formats.test.ts | WebP chunk check (only VP8/VP8L/VP8X/ALPH, no EXIF/XMP/ICC flags) plus sharp metadata |
| AC-2.6 | upload.test.ts | jpg, JPEG, png, webp, tiff, heic: Content-Type, MD5 of stored bytes, x-amz-meta-md5 |
| AC-2.7 | formats.test.ts | every RAW extension, upper and lower case |
| AC-3.1 to AC-3.4 | upload.test.ts | AC-3.4: crash injected in the ledger step, rerun equals an uninterrupted run |
| AC-4.1 to AC-4.8 | exif.test.ts | AC-4.4: cli half only (record year and key month) |
| AC-6.1, 6.2, 6.6 | config.test.ts | configuration only: `packages/cli/aws/` policy template and Block Public Access, put parameters |
| AC-6.4 | config.test.ts | key patterns in tracked files and in `git log --all -p` |
| AC-6.8 | config.test.ts | .gitignore entries, `git check-ignore` samples, nothing tracked |
| AC-6.9, AC-6.10 | upload.test.ts | file-time month change and a manual date; one ListObjectsV2 per run |
| AC-14.1 | upload.test.ts | default by-nc-sa, then `defaultLicense: by` applies to new photos only |

### Verify (`npm run verify -- --wave 2`)

| step | result | note |
|---|---|---|
| typecheck | PASS | |
| lint | PASS | |
| test | PASS | 18 files, 162 tests |
| locales | PASS | |
| ac-coverage | FAIL | only ACs of the other wave 2 tasks (AC-7.x, AC-12.3, AC-13.x, AC-14.3, AC-14.4) have no test yet in this branch; every w2-cli AC is covered |

### Files changed

- `packages/cli/package.json` (dependencies: sharp, heic-convert, @aws-sdk/client-s3; dev: aws-sdk-client-mock) and root `package-lock.json`
- `packages/cli/src/index.ts` (CLI entry), `packages/cli/src/upload/*.ts` (args, scan, formats, exif-reader, metadata, heif, png-icc, image, store, data, upload, report), `packages/cli/src/types/heic-convert.d.ts`
- `packages/cli/aws/` (bucket policy template, Block Public Access settings, README)
- `packages/cli/test/*.test.ts` and `packages/cli/test/helpers/`
- `tests/fixtures/heic-display-p3.heic`, `heic-display-p3.srgb.png`, `generate-heic-p3.mjs`, `README.md`

### Decisions and open items

- AC-2.5 says "checked with exiftool"; exiftool is not installed and no exiftool package is named for v1, so the test parses the WebP container (an EXIF, XMP or ICC block would be its own chunk and a VP8X flag) and checks sharp's metadata. Confirm this is acceptable.
- The HEIC `colr` profile is read by a small ISOBMFF parser and attached to heic-convert's PNG as an `iCCP` chunk, then sharp converts to sRGB (pure JS plus sharp). Only `prof`/`rICC` profiles are used; an `nclx`-only HEIC is treated as sRGB.
- Errors while writing local data (photo record, ledger) stop the run instead of being recorded as a per-photo failure, so an interrupted photo is picked up again as new on the next run. Processing and S3 errors are per-photo failures.
- A file whose last ledger status is `failed` is skipped (and counted) unless `--retry-failed` or `--force` is given. A deleted (`ignored`) photo is never uploaded again, even with `--force`.
- Hidden files (names starting with ".") are not scanned.
- A date from the file time is stored as local wall-clock time with the machine's UTC offset.
- Bucket from `GALLERY_S3_BUCKET` (optionally in the git-ignored root `.env`); region and credentials from the standard AWS chain.
- `.gitignore` (outside this task's scope) covers `.env`, `.env.*` and `*.pem`; patterns such as `credentials` or `.aws/` are not listed. Consider adding them in a separate change.
- Real-AWS halves of AC-6.1, AC-6.2 and AC-6.6 remain for w5-verify (apply `packages/cli/aws/` to the real bucket, then the anonymous and direct-S3 checks).
