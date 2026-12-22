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

- [x] `npm run lint` and the type check pass
- [x] `npm run e2e` passes locally for `e2e/admin/` (6 passed: 3 widths x 2 languages)
- [x] No changes outside "Editable directories" (plus this task file)

## Results

### AC to test mapping (UI tests in `packages/admin/ui/test/`, Playwright in `e2e/admin/`)

| AC | Test |
|---|---|
| AC-7.2 (manual; automated part only) | `wall.test.tsx` "AC-7.2 (automated part): with 5000 photos the DOM holds at most 200 thumbnails at the top, middle and end"; `layout.spec.ts` also checks the wall stays virtual in a real browser. The 50 fps check stays in w5-verify. |
| AC-7.4 (UI) | `batch.test.tsx` "AC-7.4: shows tag counts like 12/30 and a click adds the tag to or removes it from the whole batch" (en, zh-TW) and "AC-7.4: counts follow the selection (Shift range of 5 photos)" |
| AC-7.10 (preview UI and shortcuts) | `keyboard.test.tsx` "AC-7.10: the diff preview lists every changed field and matches what the save writes (Ctrl+S previews, Ctrl+S again saves)" (real server on a temp dir; listed fields and files equal the written diff) , "AC-7.10: two confirms in the same tick (Ctrl+S plus a click on confirm) send exactly one save and no false conflict" (save guarded by a synchronous ref in `App.tsx`; fails with 3 saves without it) and "AC-7.10: Left and Right switch photos, T then Enter adds a tag, Ctrl+Z undoes and Ctrl+Shift+Z redoes" |
| AC-8.29 | `gps.test.tsx` "AC-8.29: making a photo with EXIF GPS downloadable shows a privacy warning" (en, zh-TW) and "AC-8.29: a photo with only a corrected place (geoOverride) or no GPS gets no warning" |
| AC-8.33 | `gps.test.tsx` "AC-8.33: a batch download asks to confirm "N of them have GPS" and writes only after confirmation" (en, zh-TW), "AC-8.33: N comes from countWithGps() over the photos with EXIF geo; ..." and "AC-8.33: the count uses the plural key ..." |
| AC-12.4 (admin half) | `e2e/admin/layout.spec.ts` "AC-12.4: thumbnail wall and edit panels fit at phone / tablet / desktop width" (375, 768, 1280 px; zh-TW and en; single and batch panel; no horizontal overflow). Runs with `npm run e2e`, not in CI. |
| AC-12.5 (admin half) | `keyboard.test.tsx` "AC-12.5: with the keyboard alone, T focuses the tag input of the selection and Enter adds the tag to every selected photo" |
| AC-13.11 | `l10n-flow.test.tsx` "AC-13.11: filter -> select -> batch add tag -> preview diff -> save, then a rejected save (409), all in zh-TW / en" (real server; every visible text node is checked against the locale values, no `admin.*` key leaks) |
| AC-14.9 (admin half) | `panels.test.tsx` "AC-14.9: without creatorName the admin tool reminds the owner to set an author name" (en, zh-TW) and "AC-14.9: with creatorName set there is no reminder, ..." |

Other tests: `selection.test.ts` (range, toggle, box intersection, columns from width, Left/Right, filters), `start.test.ts` (token and config injection, `/thumbs/:id.webp` 200/400/404 and Host/Origin guard, API still token-guarded), `panels.test.tsx` (tag management, delete confirmation, edit errors, unsaved changes warning), `wall.test.tsx` (selection wiring, drag box, CDN fallback, filters).

### Verify (`npm run verify -- --task w3-admin-ui`)

| step | result | note |
|---|---|---|
| typecheck | PASS | root config now includes `packages/admin/ui` (via `chore/typecheck-admin`) |
| lint | PASS | typed rules and `no-literal-string` now cover `packages/admin/ui`; one warning left (`react-hooks/incompatible-library` on TanStack `useVirtualizer`) |
| test | PASS | 42 files, 313 tests |
| locales | PASS | |
| ac-coverage | PASS | spec ACs 139, covered 139 |

`npx playwright test e2e/admin`: 6 passed.

### Files changed

- `packages/admin/src/index.ts`: start script (`startAdmin`, `registerUi`, `injectPage`, `ensureBuilt`, `openerFor`); `npm run admin` builds `dist/` when missing, serves it same-origin, injects `<meta name="admin-token">` and `{"creatorNameSet": bool}`, serves `/thumbs/<md5>.webp` from `.cache/thumbs/`, opens the browser (`--no-open` skips it)
- `packages/admin/index.html`, `vite.config.ts` (env from the repo-root `.env`, so `VITE_CDN_BASE_URL` works like the cli), `vitest.config.ts` (node by default; UI tests opt into jsdom per file), `tsconfig.json`
- `packages/admin/ui/`: `App.tsx`, `main.tsx`, `api.ts`, `boot.ts`, `selection.ts`, `filters.ts`, `gps.ts`, `license.tsx`, `thumbs.ts`, `styles.css`, `components/` (ThumbWall, FilterBar, EditPanel, BatchPanel, TagInput, PlaceEditor, SaveDialog, TagManager, ConfirmDialog), `test/`
- `e2e/admin/layout.spec.ts`
- `locales/zh-TW.json`, `locales/en.json`: new keys under `admin.` only

### Not done or open

- `countWithGps()` in `core/ops.ts` counts `geo` or `geoOverride`, but AC-8.29 says `geoOverride` does not count. The UI passes only the ids with EXIF `geo` to `countWithGps()` (`ui/gps.ts`), so N matches the spec. A human should confirm; the core function or its doc may want changing in a later W2-owned fix.
- Resolved after review: the branch is rebased onto `chore/typecheck-admin`, which adds `packages/admin/ui`, `core` and `server` to the root `tsconfig.json` and the ESLint typed and `no-literal-string` globs. The lint errors this exposed in `ui/` are fixed (TagManager field lookups take the full element id; test setup polyfills go through a small `polyfill()` helper; redundant assertions and optional chains removed). No new locale keys were needed.
- `@gallery/ui`'s `ToastProvider` leaves Radix's defaults untranslated: the visually hidden announcement "Notification" and the viewport label "Notifications (F8)". Needs a `label` from the locale files in `packages/ui` (not editable here).
- The edit panel is a page region (`<aside>`), not the shared `SidePanel`, because `SidePanel` is a modal dialog that would block the wall and the Left/Right shortcuts.
- License short names (for example `CC BY 4.0`) are constants in `ui/license.tsx`, not locale strings, since FR-14 says they are never translated.
- AC-7.2 50 fps scrolling and AC-12.4 on real devices remain for w5-verify.
