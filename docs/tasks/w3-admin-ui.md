# W3 admin UI

> Wave: 3 · Suggested model: strong

## Goal

Implement the admin tool's React UI on top of the local API built in W2.

## Files to read

- `CLAUDE.md`
- `docs/spec/fr-07-admin.md`
- `docs/spec/fr-13-l10n.md` (admin strings)
- `docs/spec/fr-12-ui.md`
- `docs/spec/fr-08-2-original-download.md` (download switch and GPS warning)
- `docs/spec/fr-14-license.md` (AC-14.9, admin half only)
- `docs/spec/data-model.md`

## Editable directories

- `packages/admin/ui/` (UI code; UI tests in packages/admin/ui/test/)
- `packages/admin/index.html`
- `packages/admin/vite.config.ts`
- `packages/admin/vitest.config.ts` (jsdom for UI tests, node for the W2 tests in test/)
- `packages/admin/tsconfig.json`
- `packages/admin/src/index.ts` (the `npm run admin` start script)
- `packages/admin/package.json` (scripts only; dependencies are installed by the pre-wave PR)
- `e2e/admin/` (Playwright specs for this task)
- `locales/` (additions only under the `admin.` prefix)

## Do not modify

- `packages/admin/server/`, `packages/admin/core/`, `packages/admin/test/` (W2 code and tests)
- `packages/shared/`, `packages/ui/` (report when a new component is needed)
- `playwright.config.ts` (owned by w3-site), the root `package.json`, `package-lock.json`

## Deliverables

- Start script `packages/admin/src/index.ts`: calls `createServer({ dataDir })`, then on `server.app`:
  - serves the built UI (Vite `build` output through `@fastify/static`; `npm run admin` builds first when `dist` is missing), same-origin, so `allowedOrigins` stays empty;
  - injects into the served HTML `<meta name="admin-token">` with the per-start token, and the parsed `data/config.json` (only what the UI needs, for example whether `creatorName` is set);
  - registers `GET /thumbs/:id.webp` outside `/api`: `:id` must be 32 hex characters, the file is read from `.cache/thumbs/`, anything else is 400 or 404. The route is covered by the Host and Origin guard but needs no token; this is accepted because the same thumbnails are public on the CDN. The UI falls back to the CDN URL (`VITE_CDN_BASE_URL` + `/` + `derivativeKey("thumb", id)`) on image error;
  - opens the browser with the platform opener through `child_process`.
- Virtual-scrolling thumbnail wall with `@tanstack/react-virtual`, rows computed from the container width; click, Ctrl or Cmd to add, Shift for a range, drag to box-select, select all current filter results. Selection logic (range, toggle, box intersection) is a pure function with unit tests; component tests only wire it.
- Filters: year, tag, no tags, hidden.
- Single edit panel: title, description, date taken, tags with autocomplete, hidden, download switch, license, place correction; EXIF read-only.
- Batch edit panel: add, remove and replace tags, hide or show, set download, set license, correct place; tag counts such as 12/30.
- Tag management UI: rename, merge, delete, alias table (data operations come from W2).
- Undo and Redo buttons, delete photo, diff preview before saving, unsaved changes warning, error display for 400 and 409 responses of `/api/save`.
- Keyboard shortcuts as in FR-7: T focuses the tag input of the selection and Enter adds the tag, Left and Right switch photo, Ctrl+S saves, Ctrl+Z undoes.
- Confirmation warning for downloads with GPS ("has GPS" means `geo` is present; use `countWithGps()` from `packages/admin/core/ops.ts`; message through a plural key under `admin.`).
- A reminder banner when `creatorName` is empty (AC-14.9, admin half).
- Browser-layout checks (AC-12.4) as Playwright specs in `e2e/admin/`, each starting its own admin server in the spec (no `webServer` entry). They run with `npm run e2e`, not in CI: they must pass locally before the task is done, and w5-verify runs them again.

## Done criteria

Every AC below has a matching automated test that passes:

- AC-7.4 (UI), AC-7.10 (shortcuts)
- AC-12.4 (edit panel does not break), AC-12.5 (adding tags with the keyboard)
- manual: AC-7.2 (scrolling at 50 fps, listed in w5-verify; here only an automated check of virtual scrolling)
- AC-8.29, AC-8.33 (GPS warning and batch confirmation)
- AC-13.11
- AC-14.9 (admin half: the author-name reminder)

## Out of scope

- Changes to the API and data layer (`server/`, `core/`); if `/api` lacks something, stop and report

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] `npm run e2e` passes locally for `e2e/admin/`
- [ ] No changes outside "Editable directories"
