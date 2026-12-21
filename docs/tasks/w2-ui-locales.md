# W2 ui package and locale files

> Wave: 2 · Suggested model: medium or low

## Goal

Build the shared Tailwind design tokens and React components, and make the locale file mechanism work.

## Files to read

- `CLAUDE.md`
- `docs/spec/fr-12-ui.md`
- `docs/spec/fr-13-l10n.md`
- `docs/spec/fr-08-1-gallery-layout.md` (look of tag chips and the sort menu)
- `locales/zh-TW.json`, `locales/en.json`

## Editable directories

- `packages/ui/`
- `locales/` (only the mechanism and the `common.` and `ui.` prefixes; existing keys are not deleted)

## Do not modify

- `packages/site/`, `packages/admin/`

## Deliverables

- Design tokens (color, type, spacing, radius) and light and dark themes
- Components: button, input, tag chip, dropdown, dialog, checkbox, toast, thumbnail card, side panel, photo page frame
- i18next setup, language detection (`?lang=`), fallback to Traditional Chinese for missing translations
- A showcase page (confirm the layout before applying it)
- The language detection and switching mechanism (hook and setup); placing the switch in the header belongs to w3-site

## Done criteria

Every AC below has a matching automated test that passes:

- AC-12.3 (light and dark themes and contrast verified on the showcase page)
- AC-13.2, 13.3, 13.5, 13.6, 13.7
- AC-13.12 (text changes by editing only the locale files)

## Out of scope

- AC-12.1, 12.2, 12.4, 12.5, 12.6 need the site and admin pages to verify and belong to W3
- Feature pages of site and admin
- Choosing the component library: open question #11, decided by a person before the task starts

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
