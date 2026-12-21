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

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
