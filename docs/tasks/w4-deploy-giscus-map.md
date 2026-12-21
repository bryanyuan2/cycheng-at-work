# W4 deployment, comments, map and share previews

> Wave: 4 · Suggested model: medium

## Goal

Implement automatic GitHub Pages deployment, Giscus, the map view and (if shown feasible) static share preview pages.

## Files to read

- `CLAUDE.md`
- `docs/spec/fr-09-build-deploy.md`
- `docs/spec/fr-11-giscus.md`
- `docs/spec/fr-08-site.md` (map and share previews)
- `docs/spec/fr-13-l10n.md`

## Editable directories

- `.github/workflows/`
- `packages/site/src/features/comments/` (including `CommentsSlot.tsx`), `packages/site/src/features/map/`, `packages/site/src/features/share-preview/`
- The Vite build configuration needed for share previews (only that)
- `locales/` (additions only under the `comments.`, `map.` and `share.` prefixes)

## Do not modify

- `packages/shared/`

## Deliverables

- Deployment flow: data validation before the build; a failed build leaves the live version untouched
- Giscus with lazy loading, theme sync, always Traditional Chinese
- Map view (Leaflet plus OpenStreetMap)
- Share previews: first check that build time is acceptable, then decide whether to implement

## Done criteria

Every AC below has a matching automated test that passes:

- AC-11.2 to AC-11.7, AC-13.8
- AC-8.30
- Configuration checks: workflow contents, Giscus settings; items that need real runs (AC-9.1, 9.2, 11.1, 11.8, 8.12) go into the manual checklist of w5-verify

## Out of scope

- Full upload (W5)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
