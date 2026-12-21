# W2 admin core: local API and data layer

> Wave: 2 · Suggested model: strong

## Goal

Implement the admin tool's local API, data loading and saving, batch operations, Undo and Redo. No UI.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-07-admin.md`
- `docs/spec/fr-14-license.md` (license editing)
- `docs/spec/fr-03-dedup-ledger.md` (deletion only marks `ignored`, written to the ledger)
- `docs/spec/fr-08-2-original-download.md` (download switch and GPS check)

## Editable directories

- `packages/admin/server/` (API), `packages/admin/core/` (data layer and store)
- `packages/admin/test/` (tests of server and core), `packages/admin/package.json` (dependencies of server and core only, for example Fastify and zustand; not the `start` or `admin` scripts), `packages/admin/tsconfig*.json`

## Do not modify

- `packages/shared/`
- The UI directories of `packages/admin/`

## Deliverables

- Fastify API bound to 127.0.0.1 only, checking Host, Origin and a token generated on each start; `server/` exports `createServer()` as the entry point that W3's start script calls
- Loading `data/`, diff preview data before saving, atomic writes and `data/.backup/`
- Single and batch edits: tags, date taken, hidden, download switch, license, place correction
- Undo and Redo stacks
- Deletion only marks `ignored`
- Tag management: rename, merge, delete, aliases

## Done criteria

Every AC below has a matching automated test that passes:

- AC-7.1, AC-7.3, AC-7.4 (data layer), AC-7.5, AC-7.6, AC-7.7 (only the number of kept backups), AC-7.8, AC-7.9, AC-7.10 (diff preview data), AC-7.11, AC-7.12
- AC-14.3 (data layer; display in w3-site), AC-14.4

## Out of scope

- UI (W3)
- S3 operations (W4 sync)

## Checklist

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories" (plus the root `package-lock.json`, updated by `npm install` for the two new dependencies, and this task file)

## Results

### AC to test mapping (all in `packages/admin/test/`)

| AC | Test |
|---|---|
| AC-7.1 | `server.test.ts` "AC-7.1: the server binds to 127.0.0.1 only and refuses connections on other interfaces" |
| AC-7.3 | `save.test.ts` "AC-7.3: adding a tag to 30 photos changes exactly those 30 records and only derived counts in index.json" |
| AC-7.4 (data layer) | `ops.test.ts` "AC-7.4: tag counts of a 30-photo selection are correct and clicking a tag adds it to or removes it from the whole batch" |
| AC-7.5 | `ops.test.ts` "AC-7.5: every batch operation can be undone and redone ..." and "AC-7.5: several steps undo in reverse order ..." |
| AC-7.6 | `ops.test.ts` "AC-7.6: renaming a tag ..." and "AC-7.6: merging tags ..." |
| AC-7.7 (kept backups) | `save.test.ts` "AC-7.7: each save backs up the files it changes and keeps only the latest N backups per file" |
| AC-7.8 | `server.test.ts` "AC-7.8: with no network the tool starts, loads, previews and saves; nothing connects beyond loopback" |
| AC-7.9 | `save.test.ts` "AC-7.9: a deleted photo is marked ignored in the ledger and is gone from the gallery JSON" |
| AC-7.10 (preview data) | `save.test.ts` "AC-7.10: the preview lists every changed field and file, matching the git diff of what is written" and "AC-7.10: a save based on stale data is refused and writes nothing" |
| AC-7.11 | `ops.test.ts` "AC-7.11: entering an alias tag stores the canonical tag; ..."; `save.test.ts` "AC-7.11: alias input, rename, merge, delete and alias mapping each save canonical tags to disk" and "AC-7.11: a raw alias tag in a save request is written as the canonical tag" |
| AC-7.12 | `server.test.ts` "AC-7.12: requests without the token, with a wrong token, a foreign Origin or a foreign Host are refused" and "AC-7.12: every start generates a different random token" |
| AC-14.3 (data layer) | `save.test.ts` "AC-14.3: changing one photo to `by` saves that photo only; every other record is unchanged" |
| AC-14.4 | `save.test.ts` "AC-14.4: setting 30 photos to cc0 changes exactly those records, ... and can be undone" |

### Verify (`npm run verify -- --wave 2`, on this branch alone)

| step | result | note |
|---|---|---|
| typecheck | PASS | |
| lint | PASS | |
| test | PASS | 15 files, 126 tests (admin: 3 files, 21 tests) |
| locales | PASS | |
| ac-coverage | FAIL | only ACs of `w2-cli` and `w2-ui-locales` (AC-1.x to 6.x, 12.3, 13.x, 14.1); every AC of this task has a test. Passes once the other wave 2 branches are merged. |

### Files changed

- `packages/admin/package.json`: dependencies `fastify`, `zustand` (scripts unchanged); root `package-lock.json` follows
- `packages/admin/core/`: `editor-data.ts` (state and save request), `ops.ts` (edits, batch tag counts, GPS count, tag management), `store.ts` (Zustand vanilla store with Undo and Redo), `diff.ts` (preview types, field diff), `errors.ts`, `repo.ts` (load, preview, save, ledger), `backups.ts` (keep latest N), `index.ts` (browser-safe entry), `node.ts` (Node entry)
- `packages/admin/server/`: `index.ts` (`createServer()`), `security.ts` (Host, Origin, token)
- `packages/admin/test/`: `fixtures.ts`, `ops.test.ts`, `save.test.ts`, `server.test.ts`

### Notes for W3 (`w3-admin-ui`)

- `createServer({ dataDir, port?, allowedOrigins?, keepBackups? })` returns `{ app, token, listen(), close() }`; `listen()` always binds 127.0.0.1 and returns the base URL. The start script must hand `token` to the tool's page (for example injected into the served HTML); the page sends it as `x-admin-token`. Routes registered on `app` outside `/api` get the Host and Origin checks but no token check, so the page itself can be served there.
- API: `GET /api/data` -> `{ revision, photos, aliases, config }`; `POST /api/preview` and `POST /api/save` take `toSaveRequest(data, revision)`; save returns `{ preview, data }` with the new revision; a stale revision gives 409.
- UI code imports `packages/admin/core/index.ts` (browser-safe); `core/node.ts` is Node only.

### Not done or open

- AC-7.7 crash safety (kill while saving) is covered by `w1-shared`; this task only checks the number of kept backups (default 20 per file, `DEFAULT_KEEP_BACKUPS`).
- `packages/admin/server` and `packages/admin/core` are outside the `typed` globs of `eslint.config.js` and the root `tsconfig.json` include; they are type checked through the tests that import them, but type-aware lint rules do not run on them. Widening those globs is outside this task's directories.
