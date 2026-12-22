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
- manual: AC-8.6 (real iOS Safari and Android Chrome devices, listed in w5-verify)

## Out of scope

- Map, share previews (W4), comments (W4), download button (W4)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] `npm run e2e` passes locally for `e2e/site/`
- [ ] No changes outside "Editable directories"
