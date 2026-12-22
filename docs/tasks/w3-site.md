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

- `packages/site/`
- `locales/` (additions only under the `nav.`, `gallery.`, `photo.`, `license.` and `site.` prefixes)

## Do not modify

- `packages/shared/`, `packages/ui/` (report when a new component is needed)

## Deliverables

- Header, tag bar, masonry (shortest-column algorithm), sort menu
- Filter state synced with URL parameters
- Single photo page `/photo/<id>` (look up `photoYears` first, then load that year's JSON), not-found page
- License display, `rel="license"`, JSON-LD
- 404.html redirect and base path
- Language switch in the header (the detection mechanism comes from W2)
- Data filtering before the build (`dist` has no hidden photo data, AC-8.5), and `index.json` validated with `buildIndex()`
- "Recently added" in the sort menu, and the "Filter" panel (year, camera, lens, license)
- Two empty slot components reserved on the single photo page, `packages/site/src/features/download/DownloadSlot.tsx` and `packages/site/src/features/comments/CommentsSlot.tsx`, for W4 to fill in separately

## Done criteria

Every AC below has a matching automated test that passes:

- AC-8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11, 8.34
- AC-8.13 to AC-8.22
- AC-8.31, 8.32
- AC-14.5 to AC-14.10
- AC-12.1, 12.2, 12.4 (thumbnail wall), 12.5 (opening a photo and going back), 12.6
- AC-13.9, 13.10
- manual: AC-8.6 (real iOS Safari and Android Chrome devices, listed in w5-verify)

## Out of scope

- Map, share previews (W4), comments (W4), download button (W4)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
