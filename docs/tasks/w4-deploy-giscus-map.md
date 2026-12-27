# W4 deployment, comments, map and share previews

> Wave: 4 · Suggested model: medium

## Goal

Implement automatic GitHub Pages deployment, Giscus, the photo page location map and (if shown feasible) static share preview pages.

## Files to read

- `CLAUDE.md`
- `docs/spec/fr-09-build-deploy.md`
- `docs/spec/fr-11-giscus.md`
- `docs/spec/fr-08-site.md` (map and share previews)
- `docs/spec/fr-13-l10n.md`

## Editable directories

- `.github/workflows/`
- `packages/site/src/features/comments/` (including CommentsSlot.tsx), `packages/site/src/features/map/`, `packages/site/src/features/share-preview/`
- `packages/site/src/photo/PhotoPage.tsx` (only the import and placement of `MapSlot` in the info area, next to `DownloadSlot`)
- `packages/site/src/vite-env.d.ts` and `packages/site/README.md` (only the new VITE_GISCUS_* and VITE_SITE_URL variables)
- `packages/site/vite.config.ts` (only what share previews need)
- `packages/site/test/comments/`, `packages/site/test/map/`, `packages/site/test/share-preview/`, `packages/site/test/deploy/` (tests; deploy/ holds the workflow check)
- `scripts/validate-data.mjs` (new: the data validation run before the build)
- `packages/site/package.json` (only if a script entry is needed; dependencies are already installed on main)
- `locales/` (additions only under the `comments.`, `map.` and `share.` prefixes)

## Do not modify

- `packages/shared/`

## Deliverables

- Deployment flow in `.github/workflows/deploy.yml`: triggered on push to `main`; job `build` runs `node scripts/validate-data.mjs` (parses `data/` with `parseWith` and the `photosYear`, `index` and `config` schemas from `shared`) and then the site build; job `deploy` has `needs: build` and uses `actions/deploy-pages`, so a failed validation or build leaves the live version untouched. `VITE_BASE_PATH`, `VITE_CDN_BASE_URL`, `VITE_SITE_URL` and the `VITE_GISCUS_*` values come from GitHub Actions repository variables (`vars.*`). Permissions: `pages: write`, `id-token: write`, `contents: read`. A test in `packages/site/test/deploy/` checks the workflow contents (triggers, step order, `needs`, permissions) by string matching; there is no YAML parser dependency. Name it `AC-9.2: ...` (configuration half only; the real run stays in w5-verify).
- Giscus with lazy loading, theme sync, always Traditional Chinese: a plain `<script src="https://giscus.app/client.js">` element (no `@giscus/react`) with `data-mapping="specific"`, `data-term=<photo id>`, `data-strict="1"`, `data-reactions-enabled="1"`, `data-lang="zh-TW"`. Repo and category settings come from build-time env variables `VITE_GISCUS_REPO`, `VITE_GISCUS_REPO_ID`, `VITE_GISCUS_CATEGORY` and `VITE_GISCUS_CATEGORY_ID` (`Config` in `shared` has no Giscus field); tests use fake values. Reuse the existing `photo.comments.*` locale keys (title, sign-in hint) and add `comments.*` only for new strings (for example loading and error text).
- Location map on the single photo page (Leaflet plus OpenStreetMap), no separate page or route: `MapSlot({ photo })` renders nothing without a location (`geoOverride ?? geo`), otherwise one `circleMarker`, centered at zoom 13, scroll-wheel zoom off. Plain `leaflet` inside an effect (no `react-leaflet`). Tests mock `leaflet` (`vi.mock`). Label key `map.location`.
- Share previews: first measure the build on 200 synthetic photos and extrapolate to 2000. Implement only if the extra build time for 2000 photos is at most 60 s. If over, record the measurement at the end of this task file, implement nothing, and add AC-8.12 as skipped to the w5-verify manual checklist. If implemented: absolute URLs from `VITE_SITE_URL` (site origin) and `VITE_CDN_BASE_URL`, no page for hidden photos (AC-8.5, check by scanning `dist`), and no `placehold.co` URL (AC-8.38).

## Done criteria

Every AC below has a matching automated test that passes:

- AC-11.2 to AC-11.7, AC-13.8
- AC-8.30
- Configuration checks: workflow contents, Giscus settings; items that need real runs (AC-9.1, 9.2, 11.1, 11.8, 8.12) go into the manual checklist of w5-verify
- AC-8.71 (feature change feat/home-seo)
- AC-8.76 (feature change, Lighthouse audit of 2026-12-26)
- AC-8.77 (feature change, Lighthouse audit of 2026-12-26)
- AC-8.84 (feature change, site icon of 2026-12-27)

## Out of scope

- Full upload (W5)
- Real Giscus repo, Discussions category and Giscus app installation (before w5-verify)

## Checklist

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories"

---

## Result

### AC to test mapping

| AC | Test |
|---|---|
| AC-11.2 to AC-11.7, AC-13.8 | `packages/site/test/comments/comments.test.tsx` |
| AC-8.30 | `packages/site/test/map/map.test.tsx` (leaflet mocked; marker, zoom 13, no map without location, created once, `/map` is not found) |
| AC-9.2 (config half) | `packages/site/test/deploy/workflow.test.ts`, `validate-data.test.ts` |
| AC-8.12, 8.5, 8.38 (share previews) | `packages/site/test/share-preview/share-preview.test.ts` |
| AC-9.1, AC-9.2 (real run), AC-11.1, AC-11.8, AC-8.12 (real apps) | manual, w5-verify |

### Share preview measurement

200 synthetic photos: 1.7 s for the whole share-page step (data validation, 200 writes), so about 17 s for 2000, under the 60 s limit. Implemented: `src/features/share-preview/` writes `dist/photo/<id>/index.html` (built index.html plus Open Graph tags) when `VITE_SITE_URL` and `VITE_CDN_BASE_URL` are set.

### Verify

typecheck PASS, lint PASS, test PASS (393 tests), locales PASS, ac-coverage PASS.

### Files changed

Workflow `.github/workflows/deploy.yml`; `scripts/validate-data.mjs`; site `features/comments`, `features/map`, `features/share-preview`, `photo/PhotoPage.tsx` (one import and placement), `vite.config.ts`, `vite-env.d.ts`, `README.md`; new tests under `test/comments|map|deploy|share-preview`; locale keys `comments.loadError` and `map.location`; spec `fr-08-site.md` (owner-authorized: map moved to the photo page).

### Scope

Only the listed paths changed. The owner moved the map from its own page to the single photo page: no `/map` route, no header link; `docs/spec/fr-08-site.md` was updated by owner authorization.

### Not done

Real Giscus repo, Pages run and share previews in real apps (w5-verify). Repository variables (`vars.*`) must be set by the owner.
