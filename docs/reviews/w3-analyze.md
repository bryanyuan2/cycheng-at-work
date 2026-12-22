# Wave 3 pre-run analysis

Scope: `docs/tasks/w3-admin-ui.md`, `docs/tasks/w3-site.md`, the FR files they list, `docs/plan.md`, `docs/spec/open-questions.md`, `docs/tasks/HANDOFF.md`, `packages/shared/API.md`, the W2 outputs now in the tree (`packages/admin/server`, `core`, `packages/ui`) and the `package.json` files. The warnings of `wave-analyze.mjs` (open questions #9, #14, #19, #20) are not repeated.

Verdict: no hard blocker from open questions. Five items under "Must fix" would stall a task runner mid-wave (a decision that needs a file outside its editable directories, or an AC that jsdom cannot test). Fix them in a `docs/w3-analyze` PR before `/wave-run 3`.

## Blockers

None. HANDOFF.md "Before you start" (line 9-10) lists nothing for W3; open questions #9, #14, #19, #20 all keep their defaults without breaking W3 (AC-14.9 already covers a missing `creatorName`; #14 means `downloadable` defaults to false, which the admin switch assumes).

## Must fix before running

**M1. No place to run browser-layout tests, but six auto ACs need real layout.**
AC-12.4 (no horizontal scrollbar at 375 px, `w3-site.md` line 49 and `w3-admin-ui.md` line 40), AC-8.14, AC-8.19 (2/3/4 columns), AC-13.9 (English at phone width) and AC-8.2 (p95 under 200 ms "in desktop Chrome") cannot be proven in jsdom: it has no layout engine. `playwright.config.ts` sets `testDir: "e2e"` and says e2e is "run by a dedicated job", but `.github/workflows/ci.yml` has no such job, `e2e/` does not exist, and neither task lists `e2e/` or the workflow as editable. A runner would either write a fake jsdom test or break the scope rule.
Proposed fix, in both task files: (a) add `e2e/` (files `e2e/site-*.spec.ts` and `e2e/admin-*.spec.ts`, so the two tasks do not collide) and the `playwright.config.ts` `webServer` entry to the editable list; (b) say that the pure parts are unit tested (column count from width, shortest-column placement, filter and sort functions) and the browser parts are Playwright specs run by `npm run e2e` (new root script, owned by w3-site, the first task to merge); (c) decide whether CI gets an `e2e` job. If not in this wave, say that the specs must pass locally and are listed in the w5-verify checklist, and that `check-ac-coverage.mjs` counts `e2e/*.spec.ts` (CLAUDE.md rule 11 already says so). Playwright browsers are not an npm dependency (`npx playwright install chromium`).

**M2. The site has no source for the CDN origin or the Pages base path.**
`w3-site.md` line 35 says "404.html redirect and base path" and FR-6 says images come from CloudFront, but `Config` (API.md lines 150-156) has no CDN field, `derivativeKey()` returns only a key, and no doc names an env variable. AC-8.11 (copy link "including the site's base path") and AC-8.9 depend on the base path; W4's deploy task will need the same value. Adding a field to `Config` would be a contract change, which is forbidden mid-wave.
Proposed fix, in `w3-site.md` Deliverables: build-time env variables only, `VITE_CDN_BASE_URL` (origin of CloudFront, no trailing slash; image URL = base + `/` + `derivativeKey(size, id)`) and `VITE_BASE_PATH` (default `/`; Vite `base`, router `basename`, 404.html redirect target all derive from it). Tests set both explicitly. Document them in `packages/site/README.md` so W4 sets them in the deploy workflow. The admin tool reuses `VITE_CDN_BASE_URL` for its CDN thumbnail fallback (see M3).

**M3. The admin UI cannot get thumbnails or the token with the W2 server as built.**
`packages/admin/server/index.ts` lines 79-84 serve only `/api/data`, `/api/preview`, `/api/save`, and every `/api` route needs the `x-admin-token` header (`<img>` tags cannot send headers). FR-7 line 9 requires thumbnails from `.cache/thumbs/<id>.webp` first, then the CDN. `server/` is off limits to W3 (`w3-admin-ui.md` line 26). The comment at `server/index.ts` lines 1-3 says the start script hands the token to the page, but nothing says how, or how the UI itself is served (Vite dev server on another port needs `allowedOrigins`).
Proposed fix, in `w3-admin-ui.md`: the start script (`packages/admin/src/index.ts`) calls `createServer({ dataDir })`, then on `server.app` (a) serves the built UI (Vite `build` output through `@fastify/static`, or Vite middleware mode) with the token injected as `<meta name="admin-token">`, so the page is same-origin and `allowedOrigins` stays empty, and (b) registers `GET /thumbs/:id.webp` outside `/api`, where `:id` must match 32 hex characters (no path traversal), reading `.cache/thumbs/` and answering 404 otherwise; the UI then falls back to the CDN URL on `onError`. This route is covered by the Host and Origin guard but has no token, and the task must state that this is accepted (thumbnails are public on the CDN anyway). Add a test: a non-hex id and `../` get 400/404, a foreign Host is refused. If the owner prefers token-protected thumbnails, the UI must `fetch` them with the header and use blob URLs; say so instead.

**M4. `w3-admin-ui` editable scope is ambiguous, and it forbids what the task needs.**
The task lists `packages/admin/ui/` and "root-level configuration of `packages/admin/`" (lines 20-22), and the wave-analyze output shows the dir as `packages/admin/`, which as a path prefix also covers `server/`, `core/` and `test/`; `wave-check` would then pass edits to W2 code. It is meant as the narrow list below. Also missing from the list: `packages/admin/test/` (W2 tests live there, `docs/testing.md` line 7), UI test location, a Vitest config (the root `vitest.config.ts` uses `projects: ["packages/*"]`; admin has no config, so UI tests would run in the `node` environment and need jsdom), and UI dependencies in `packages/admin/package.json` (W2 reserved that file for server and core dependencies only).
Proposed fix: replace the second bullet by an explicit list: `packages/admin/index.html`, `vite.config.ts`, `vitest.config.ts` (jsdom for `ui/**` tests, node for the W2 tests, via a per-project or `environmentMatchGlobs` setting), `tsconfig*.json`, `src/index.ts` (the start script that calls `createServer()`), `package.json` (the `start` script and UI dependencies only, existing server and core dependencies untouched), and put UI tests in `packages/admin/ui/test/` (add it explicitly). State "Do not modify: `server/`, `core/`, `test/`" (W2's). Same for `w3-site`: the `package.json` there is a stub (`node src/index.ts` scripts), so list `packages/site/package.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `public/404.html` explicitly (all inside `packages/site/`, already allowed).
Overlap with `w3-site`: none (disjoint dirs). Both tasks add UI dependencies to different `package.json` files but both touch the root `package-lock.json`; expect a lockfile merge conflict, so the second PR must rebase and run `npm install` rather than hand-merge.

**M5. AC-14.9 has an unowned half, and FR-7 requirements have no deliverable.**
AC-14.9 (`fr-14-license.md`) ends with "the admin tool reminds the owner to set an author name". `ac-status.md` assigns AC-14.9 to `w3-site` only, and `w3-admin-ui.md` does not mention it, so the reminder is built by nobody (task rule 8 says a split AC gives each task the half it names). Likewise `w3-admin-ui.md` Deliverables (lines 30-33) cover only part of FR-7:
- missing filters (year, tag, no tags, hidden; FR-7 line 13);
- single-edit fields: title, description, date taken, tag autocomplete, hidden, download switch, license, place correction (the W2 ops `setTitle`, `setTakenAt`, `setGeoOverride` etc. exist, so the UI is the only missing piece);
- batch operations: remove tags, replace tags, hide or show, set download, set license, correct place;
- tag management UI (rename, merge, delete, alias table) is listed but has no AC except AC-7.11, which W2 owns at data level;
- Undo and Redo buttons (AC-7.5 UI side), delete photo (AC-7.9; `deletePhotos` exists), error display for 400/409 responses of `/api/save`.
Proposed fix: add these as explicit Deliverables, and add to Done criteria "AC-14.9 (admin half: a reminder banner when `creatorName` is empty; `GET /api/data` must expose `config`, confirm in `packages/admin/core/editor-data.ts`)", plus an `ac-status.md` note so the AC is owned by both tasks. If `EditorData` does not carry `config`, stop and report (contract change).

## Should fix

**S1. Ambiguous ACs: proposed rewordings** (so each can be one test).
- AC-7.2 (`fr-07-admin.md` line 24): "DOM holds at most 200 thumbnail nodes" - define as "at most 200 elements matching `[data-testid="thumb"]` with 5000 photos loaded, at the top, after scrolling to the middle and to the end". The 50 fps half stays manual (w5-verify), as the task says.
- AC-8.1 (`fr-08-site.md`): "first year JSON in the sort direction" - define "date newest first loads the newest year in `photoYears`; oldest first loads the oldest year; scrolling a sentinel into view loads the next year in that direction; a tag filter or 'recently added' loads every year, one request per year in parallel". Test with a `fetch` spy and a mocked `IntersectionObserver`.
- AC-8.2: "p95 screen update time under 200 ms in desktop Chrome" - split: (unit) the filter-plus-sort function over 5000 synthetic photos has p95 under 50 ms over 20 changes in Node; (e2e, M1) the Performance API measure in Chromium, 20 filter changes, p95 under 200 ms. State the machine class as "the CI runner or the owner's laptop, not asserted in CI if flaky".
- AC-8.3: "state is fully restored" - define state as the set `{tags, sort, year, camera, lens}`; test: render at a URL, assert the visible photo ids equal the filter result, then re-mount.
- AC-8.4: define the format: `<date> · <camera> · <lens>`, date through `formatDate(takenAt, lang)`, missing fields and their separators omitted, never `undefined`, `null` or an empty segment; table-driven test over the 8 present/absent combinations.
- AC-8.7: "going back keeps the earlier filters and scroll position" - jsdom has no scrolling; reword: "going back restores the filter query and calls `window.scrollTo` with the `scrollY` saved before opening (React Router `ScrollRestoration` or an equivalent store); the real scroll check is an e2e spec".
- AC-8.17: reword to the algorithm: "photo i goes into the column with the smallest accumulated height (ties: lowest column index); for 8 photos of given aspect ratios the layout function returns the expected column per photo, and the DOM order equals the data order". "Left to right, top to bottom" is only true for equal heights.
- AC-8.22: "selected state clearly distinguishable without relying on color alone" - reword: "a selected tag chip has `aria-pressed="true"` and a non-color marker (check icon or underline) that an unselected chip lacks; the selected sort item has `aria-checked`/a check icon; Tab, Enter/Space and arrow keys operate both".
- AC-8.31: "photos without uploadedAt come last" conflicts with the contract: `Photo.uploadedAt` is required (API.md line 129), so such records cannot be parsed. Reword: "orders by `uploadedAt` descending, ties by `takenAt` descending then id; a record whose `uploadedAt` is missing or invalid (built without the schema in the test) sorts last and does not throw".
- AC-12.1: "look the same" - reword: "no file under `packages/site/src` or `packages/admin/ui` defines its own button, input, tag chip, dropdown, dialog, checkbox, toast, thumbnail card or side panel; both import them from `@gallery/ui` (static check), and a rendered button has the same class list in both apps".
- AC-12.2: reword: "both apps import `@gallery/ui/styles/tokens.css` and use no color literals of their own; building each app with a changed `--color-primary` changes the built CSS of both".
- AC-12.5: the keys are not defined. Define: on the site Enter opens a focused thumbnail, Left and Right go to previous and next photo, Escape returns to the wall with the earlier filters; in admin T focuses the tag input of the selection and Enter adds the tag. Matching FR-7 line 18.
- AC-12.6: say how it is measured: "the test runs `vite build` for `packages/site` and gzips every `*.css` in `dist/assets` with `node:zlib`; total at most 50 KB (51,200 bytes)". Needs the Tailwind Vite plugin (see Dependencies).
- AC-13.11: reword: "in zh-TW and in en, the flow filter -> select -> batch add tag -> preview diff -> save, and a rejected save (HTTP 409 from the API) run to the end; every visible string equals a value in the locale file, and no text matches the `admin.*` key pattern".
- AC-8.29/8.33: define the message through a plural key (`admin.download.gpsWarning_one/_other`, "N of them have GPS") and say that "has GPS" means `geo` present (the public download keeps EXIF GPS, not `geoOverride`), using `countWithGps()` from `packages/admin/core/ops.ts`.
- AC-8.5: define "no data": after a production build, no file under `dist/` contains the id of a hidden photo, and `dist/` contains none of `ledger.jsonl`, `.backup`, `.sync-state.json`, `.cache`, `aliases.json`. The task should also say whether `config.json` is copied (it must be, for `creatorName`/`creatorUrl`; it holds no secret) and which `data/` files are public (allowlist: `index.json`, `photos-YYYY.json` without hidden records, `config.json`).

**S2. Site deliverables miss requirements that ACs rely on.** `w3-site.md` lines 30-39 omit: hover title and date plus the always-visible variant on touch (FR-8.1), lazy loading with reserved space, empty state with "Clear filters" (AC-8.21), previous/next and EXIF summary on the photo page, copy-link button with the Web Share API (AC-8.11), loading progress while all years load (AC-8.1), the "More" tag menu (P1, FR-8.1), and the theme toggle in the header (FR-8.1 line 11; `ThemeProvider` exists). Add one bullet each; they cost nothing if the runner has them in the checklist.

**S3. "`index.json` validated with `buildIndex()`" (`w3-site.md` line 37) is unclear.** Say: the build step recomputes `buildIndex(nonHiddenPhotos, config)` and fails when it differs from `data/index.json`, and parses every file with `photosFileSchemaFor(year)`.

**S4. Header navigation points to a W4 route.** `nav.map` exists in `locales/zh-TW.json` and FR-8 routes include `/map`, but the map is out of scope here (`w3-site.md` line 55). Say: the header shows the map link only when the route exists (W4 adds it), and `/map` falls to the not-found page until then.

**S5. Locale prefix gaps.** `w3-site` may add keys only under `nav. gallery. photo. license. site.`; the toggles and switch use existing `theme.*`, `language.*`, `common.*` keys, which is fine, but any new aria-label for them cannot be added. Existing license strings live under `photo.license.*` (12 keys) while the task allows a new `license.` prefix; tell the runner to reuse `photo.license.*` and use `license.` only for new keys, to avoid two sources. The 404/not-found text uses `photo.notFound.*` (exists). `error.*` is not in either task's prefixes; use `admin.` and `site.` for load errors.

**S6. Admin UI testability.** `ThumbnailCard`, `SidePanel` and `Dialog` come from `packages/ui`; box-select and Shift range need pointer events, which jsdom only simulates. Say that selection logic (range, add, box intersection) lives in a pure function with unit tests, and the component tests only wire it.

**S7. AC ownership oddities.** AC-8.23 (no original is requested) is owned by `w4-sync` in `ac-status.md` although it is a site network test; W3 must not request originals anyway, so add one cheap guard test in w3-site ("no URL in the rendered HTML matches `/originals/`") and note it. AC-14.3 (display half) has no W3 owner; AC-14.5 covers it, so no action beyond a note.

## Questions for the owner

1. E2E in CI (M1): add an `e2e` job running Chromium (about 1 to 2 minutes), or keep e2e local and in w5-verify?
2. Admin thumbnails (M3): is a token-free `GET /thumbs/<id>.webp` (guarded by Host and Origin only) acceptable, or must thumbnails need the token?
3. CDN origin and base path (M2): confirm `VITE_CDN_BASE_URL` and `VITE_BASE_PATH` as the mechanism, and the repository name for the Pages path (needed by W4 and w5-verify, not by W3 tests).
4. Admin virtual scrolling: own windowed grid (more code, full control of box-select) or `@tanstack/react-virtual` (new dependency)? Recommendation: `@tanstack/react-virtual`, with rows computed from the container width.
5. Admin UI delivery (M3): built static files served by Fastify (needs `@fastify/static`) or Vite in middleware mode (starts slower, nothing new to ship)? Recommendation: build once, serve static; `npm run admin` runs the build if `dist` is missing.
6. Site shortcut keys (AC-12.5): confirm Enter, Left, Right, Escape as defined above.

## Owner decisions

The owner accepted the proposed fixes for M1 to M5 and S1 to S7, applied in the `docs/w3-analyze` PR:

1. E2E: no CI job in W3. Browser-layout specs live in `e2e/site/` (w3-site, which also owns `playwright.config.ts`) and `e2e/admin/` (w3-admin-ui, starting its own server in the spec). They run with the new root script `npm run e2e`, must pass locally before a task is done, and w5-verify runs them on `main`.
2. Admin thumbnails: a token-free `GET /thumbs/:id.webp`, guarded by Host and Origin only, is accepted.
3. CDN origin and base path: `VITE_CDN_BASE_URL` and `VITE_BASE_PATH` build-time env variables. The repository name for the Pages path is decided in W4.
4. Admin virtual scrolling: `@tanstack/react-virtual`.
5. Admin UI delivery: built static files served by Fastify through `@fastify/static`, built on start when `dist` is missing. The token and the needed config are injected into the served HTML.
6. Shortcut keys as defined in S1 (AC-12.5).

`EditorData` and `/api/data` carry no `config`, so the admin half of AC-14.9 reads `config.json` in the start script (editable by w3-admin-ui) and injects it into the page; no contract change.

## Dependencies to install

Versions follow what `packages/ui/package.json` already pins.

Site (`packages/site/package.json` has no dependencies at all):
- react, react-dom -> @gallery/site
- react-router (v7; plan.md line 62) -> @gallery/site
- i18next, react-i18next -> @gallery/site (peer dependencies of `@gallery/ui`)
- @gallery/ui, @gallery/shared -> @gallery/site (workspace `*`)
- vite, @vitejs/plugin-react, @tailwindcss/vite, tailwindcss -> @gallery/site (plan.md line 60: one Vite project each)
- jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, @types/react, @types/react-dom -> @gallery/site (devDependencies; today only `ui` has them)

Admin (`packages/admin/package.json` has fastify and zustand only):
- react, react-dom -> @gallery/admin
- i18next, react-i18next -> @gallery/admin
- @gallery/ui, @gallery/shared -> @gallery/admin (workspace `*`; W2 code imports shared without declaring it)
- vite, @vitejs/plugin-react, @tailwindcss/vite, tailwindcss -> @gallery/admin
- @tanstack/react-virtual -> @gallery/admin (if question 4 is answered that way; plan.md line 64 names no library)
- @fastify/static -> @gallery/admin (if question 5 is answered that way)
- jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, @types/react, @types/react-dom -> @gallery/admin (devDependencies)

Not needed this wave: leaflet and react-leaflet (W4 map), any gzip library (`node:zlib`), a browser-opening package (use `child_process` with the platform opener). Playwright is already in the root `package.json`; only the browser download (`npx playwright install chromium`) is missing.
