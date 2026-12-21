# W1 shared package

> Wave: 1 · Suggested model: strong

## Goal

Build the data contract and base tools every later task depends on. Once done, the contract is frozen; later changes need a person's decision.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-05-data-model.md`
- `docs/spec/fr-03-dedup-ledger.md` (ledger structure)
- `docs/spec/fr-14-license.md` (license field and config)
- `docs/spec/fr-04-exif.md` (year derivation and time zone rules)
- `docs/spec/fr-15-sync.md` (snapshot comparison rules; the snapshot structure follows `data-model.md`)

## Editable directories

- `packages/shared/`

## Do not modify

- Every other package

## Deliverables

- zod schemas: photo record, ledger (with a version field), `config.json`, `aliases.json`, `index.json` (with `photoYears`), `.sync-state.json`
- JSON read and write tools with atomic writes and backups to `data/.backup/`
- Serialization with fixed key order and array order
- Tag normalization and alias conversion
- MD5 tool and year derivation (year in local time)
- `buildIndex()`: computes `index.json` from photo records (hidden photos not counted, with `photoYears`), shared by the cli, admin and site builds
- Exported types for every schema, for the other packages

## Done criteria

Every AC below has a matching automated test that passes:

- AC-5.1 (at most 1 MB gzipped, verified with 5000 synthetic records)
- AC-5.2 (an unchanged photo saved again gives an empty diff)
- AC-5.3 (data not matching the schema is refused)
- AC-5.4 (sorting with and without time zone offsets mixed)
- AC-14.2 (refused when license is missing or outside the enumeration)
- AC-4.4 (year is the year in local time)
- The atomic write part of AC-7.7 (a forced kill never leaves corrupt JSON; the number of kept backups belongs to w2-admin-core)

## Out of scope

- Any S3, EXIF or UI code

## Checklist

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories" (the root `package-lock.json` was also updated for the new zod dependency)

## Test results

- `npm run typecheck`, `npm run lint`, `npm run check:locales`, `node scripts/check-ac-coverage.mjs --wave 1` pass (wave 1 has no auto AC without a test)
- `npm test`: 8 test files, 94 tests, all passing; shared has 6 test files and 73 tests
  - AC-5.1: 5000 synthetic records, index.json plus 22 photos-*.json about 0.51 MB gzipped (538,664 bytes); pessimistic data (a 12-character Chinese title per photo, a 60-character Chinese description on 40%, 5 tags per photo from a pool of 300) about 1.06 MB (1,110,384 bytes), recorded but not judged; the owner decides
  - AC-5.2, AC-5.4: `test/canonical.test.ts`
  - AC-5.3, AC-14.2, AC-4.4: `test/schemas.test.ts` (each AC-5.3 case checks the error path and code)
  - AC-7.7 (atomic write part): `test/json-io.test.ts` kills a child process with SIGKILL mid-write 20 times; the file is always complete JSON that passes the schema
  - Entry points: `test/entry-points.test.ts` checks that the import graph of `@gallery/shared` has no Node built-in modules, and pins the export lists of both entry points
