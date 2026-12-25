# W3 site: public site

> Wave: 3 · Suggested model: strong

## Goal

Implement the public site: thumbnail wall, tag bar, sorting, single photo page, license display, routing and the GitHub Pages 404 redirect.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-08-site.md`
- `docs/spec/fr-08-1-gallery-layout.md`
- `docs/spec/fr-14-license.md` (display)
- `docs/spec/fr-12-ui.md` and the components of the `ui` package
- `docs/spec/fr-13-l10n.md`
- `docs/spec/fr-06-s3-cdn.md` (resized image URLs and caching)

## Editable directories

- `packages/site/` (including its package.json scripts, index.html, vite.config.ts, vitest.config.ts, tsconfig.json, public/404.html and README.md; dependencies are installed by the pre-wave PR)
- `e2e/site/` (Playwright specs for this task)
- `playwright.config.ts` (the `webServer` entry for the site preview)
- `locales/` (additions only under the `nav.`, `gallery.`, `photo.`, `license.` and `site.` prefixes)

## Do not modify

- `packages/shared/`, `packages/ui/` (report when a new component is needed)
- `packages/admin/`, the root `package.json`, `package-lock.json`

## Deliverables

- Header with language switch (the detection mechanism comes from W2) and theme toggle (`ThemeProvider` exists in `ui`); the map link is shown only once the `/map` route exists (W4 adds it), and `/map` falls to the not-found page until then
- Tag bar with the "More" tag menu (P1), masonry (shortest-column algorithm), sort menu including "Recently added", and the "Filter" panel (year, camera, lens, license)
- Thumbnails: hover shows title and date, always visible on touch devices; lazy loading with reserved space; empty state with "Clear filters" (AC-8.21)
- Loading: first year by sort direction, next year on scroll, all years in parallel with progress for a tag filter or "Recently added" (AC-8.1)
- Filter state synced with URL parameters
- Single photo page `/photo/<id>` (look up `photoYears` first, then load that year's JSON) with previous and next, EXIF summary, and a copy-link button that uses the Web Share API where available (AC-8.11); not-found page
- License display, `rel="license"`, JSON-LD
- Image and path configuration through build-time env variables only (no `Config` change): `VITE_CDN_BASE_URL` (CloudFront origin, no trailing slash; image URL = base + `/` + `derivativeKey(size, id)`) and `VITE_BASE_PATH` (default `/`; Vite `base`, router `basename` and the 404.html redirect target all derive from it). Tests set both explicitly. Document both in `packages/site/README.md` so W4 sets them in the deploy workflow.
- 404.html redirect and base path
- Data step before the build: copy only an allowlist of `data/` to the build (`index.json`, `photos-YYYY.json` without hidden records, `config.json`; never `ledger.jsonl`, `.backup`, `.sync-state.json`, `.cache`, `aliases.json`); recompute `buildIndex(nonHiddenPhotos, config)` and fail when it differs from `data/index.json`; parse every year file with `photosFileSchemaFor(year)` (AC-8.5)
- A guard test that no URL in the rendered HTML matches `/originals/` (AC-8.23 itself is owned by w4-sync)
- Two empty slot components reserved on the single photo page, `packages/site/src/features/download/DownloadSlot.tsx` and `packages/site/src/features/comments/CommentsSlot.tsx`, for W4 to fill in separately
- Browser-layout checks (AC-12.4, 8.14, 8.19, 13.9 and the e2e half of AC-8.2) as Playwright specs in `e2e/site/`, run against `vite preview` through the `webServer` entry of `playwright.config.ts`. They run with `npm run e2e`, not in CI: they must pass locally before the task is done, and w5-verify runs them again. Pure parts (column count from width, shortest-column placement, filter and sort functions) are unit tested.
- Locale keys: reuse the existing `photo.license.*`, `photo.notFound.*`, `theme.*`, `language.*` and `common.*` keys; add new license strings under `license.` and load errors under `site.`

## Done criteria

Every AC below has a matching automated test that passes:

- AC-8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11, 8.34
- AC-8.13 to AC-8.22
- AC-8.31, 8.32
- AC-14.5 to AC-14.10 (AC-14.9: display half)
- AC-12.1, 12.2, 12.4 (thumbnail wall), 12.5 (opening a photo and going back), 12.6
- AC-13.9, 13.10
- AC-8.72 (feature change feat/load-more)
- manual: AC-8.6 (real iOS Safari and Android Chrome devices, listed in w5-verify)

## Out of scope

- Map, share previews (W4), comments (W4), download button (W4)

## Checklist

- [x] `npm run lint` and the type check pass
- [x] `npm run e2e` passes locally for `e2e/site/` (14 specs, Google Chrome channel)
- [x] No changes outside "Editable directories" (plus this task file)

## Result

### AC to test mapping

| AC | Tests |
| --- | --- |
| AC-8.1 | `packages/site/test/loading.test.tsx` (newest, oldest, sentinel, tag filter in parallel with progress, recently added, tag counts from index.json); `gallery.test.tsx` (failed year shows retry) |
| AC-8.2 | `filters.test.ts` (Node, 5000 photos, 20 changes, p95 < 50 ms); `e2e/site/perf.spec.ts` (Chrome, p95 < 200 ms, skipped in CI; measured 19 to 23 ms) |
| AC-8.3 | `filters.test.ts` (URL round trip); `gallery.test.tsx` (exact ids at the URL, also after re-mount) |
| AC-8.4 | `photo.test.tsx` (all 8 combinations in both languages; page summary) |
| AC-8.5 | `build.test.ts` (real `vite build`: no hidden id in any dist file, data allowlist, banned files absent; stale index.json and invalid year file fail) |
| AC-8.7 | `gallery.test.tsx` (URL, filters and `window.scrollTo(0, savedY)`); `photo.test.tsx` (previous, next, back); `e2e/site/navigation.spec.ts` (real scroll position) |
| AC-8.8 | `photo.test.tsx` (only index.json and that year) |
| AC-8.9 | `redirect.test.tsx` (404.html script round trip for `/` and `/gallery/`, render at restored path); `e2e/site/navigation.spec.ts` (GitHub Pages 404 simulated with the built 404.html) |
| AC-8.10 | `photo.test.tsx` (unknown id, hidden photo, malformed id, `/map`) |
| AC-8.11 | `photo.test.tsx` (clipboard and Web Share, URL with base path) |
| AC-8.13 | `gallery.test.tsx`; `e2e/site/layout.spec.ts` |
| AC-8.14 | `e2e/site/layout.spec.ts` (375, 768, 1280 px) |
| AC-8.15, 8.16, 8.20, 8.21, 8.22, 8.32 | `gallery.test.tsx`; 8.15 and 8.32 also in `filters.test.ts` |
| AC-8.17 | `masonry.test.ts` (8 photos, 2 and 3 columns); `gallery.test.tsx` (DOM order and columns after a sort change) |
| AC-8.18 | `masonry.test.ts`; `gallery.test.tsx`; `e2e/site/layout.spec.ts` (rendered ratio) |
| AC-8.19 | `masonry.test.ts`; `e2e/site/layout.spec.ts` |
| AC-8.31 | `filters.test.ts` |
| AC-8.34 | `photo.test.tsx` |
| AC-12.1 (site half) | `ui-usage.test.tsx` (static check of `packages/site/src`; site button class list equals the ui Button) |
| AC-12.2 (site half) | `ui-usage.test.tsx` (tokens import, no color literals); `build.test.ts` (changed `--primary` changes the built CSS) |
| AC-12.4 (thumbnail wall) | `e2e/site/layout.spec.ts` |
| AC-12.5 (site half) | `gallery.test.tsx` (Enter opens); `photo.test.tsx` (Left, Right, Escape with filters); `e2e/site/navigation.spec.ts` |
| AC-12.6 | `build.test.ts` (gzipped CSS about 4.5 KB) |
| AC-13.9 | `e2e/site/layout.spec.ts` |
| AC-13.10 | `gallery.test.tsx`; `photo.test.tsx` |
| AC-14.5 to 14.9 | `photo.test.tsx` (14.9: display half) |
| AC-14.10 | `filters.test.ts`; `gallery.test.tsx` |
| AC-8.6 | manual (w5-verify) |

Also: a guard test in `photo.test.tsx` that no rendered URL contains `originals/`.

### Verify

```
step         result  note
typecheck    PASS
lint         PASS
test         PASS    files 34 passed (34); tests 273 passed (273)
locales      PASS
ac-coverage  PASS    spec ACs: 139, covered: 139
```

`npm run e2e` (site specs): 14 passed.

### Files changed

- `packages/site/`: `package.json` (scripts), `index.html`, `vite.config.ts`, `vitest.config.ts`, `README.md`, `src/**` (app, data store, gallery, photo page, layout, build data step, Vite plugin, 404 redirect, W4 slots), `test/**`
- `e2e/site/`: `helpers.ts`, `make-data.ts`, `layout.spec.ts`, `navigation.spec.ts`, `perf.spec.ts`, `.gitignore`
- `playwright.config.ts`: `webServer` for the site preview, Chrome channel, base URL, output under `.cache/`
- `locales/`: new keys under `gallery.` and `site.`

### Notes and open points

- `404.html` is generated by the Vite plugin from `VITE_BASE_PATH` instead of being a static `public/404.html`, so its base path cannot drift.
- `creatorName` and `creatorUrl` are compiled into the bundle (`virtual:site-config`) so a photo page loads only index.json and one year (AC-8.8); `config.json` is still copied to `dist/data/`.
- The masonry is a custom shortest-column layout; no Tailkits code was copied, so no third-party notice was added.
- Above 300 photos the wall mounts only thumbnails near the viewport (absolute positions are known), which keeps filter changes fast.
- Playwright uses the installed Google Chrome (`channel: "chrome"`); set `PW_CHANNEL=chromium` after `npx playwright install chromium` to use the bundled browser. This applies to admin specs too.
- `npm run build` needs a `data/` directory with `index.json`; the repo has none yet, so the build fails with a clear message until the first upload.
- Previous and next replace the history entry, so the browser back button returns to the wall in one step.
- Manual: AC-8.6 on real iOS Safari and Android Chrome (w5-verify).
