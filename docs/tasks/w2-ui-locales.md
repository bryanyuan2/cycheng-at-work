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

- shadcn/ui set up in `packages/ui` (component source copied in, Radix primitives as dependencies)
- Design tokens (color, type, spacing, radius) and light and dark themes
- Components: button, input, tag chip, dropdown, dialog, checkbox, toast, thumbnail card, side panel, photo page frame
- i18next setup, language detection (`?lang=`), fallback to Traditional Chinese for missing translations
- A showcase page (confirm the layout before applying it)
- The language detection and switching mechanism (hook and setup); placing the switch in the header belongs to w3-site
- Code location: `locales/` holds only the JSON files and the key check; the i18next setup, the `useLanguage()` hook and the formatters live in `packages/ui/src/i18n/`, so site and admin import them from one place
- Intl-based `formatDate(takenAt, lang)` and `formatNumber(n, lang)` for AC-13.6. `formatDate` formats the local wall-clock date and time in `takenAt` as written and never converts it to the browser's time zone (for example `2025-11-12T23:30:00-05:00` shows 12 November in every time zone)
- A theme provider and `useTheme()` hook: follows the system setting by default, toggles the `dark` class, and exposes the resolved theme so W4 can keep Giscus in sync

## Done criteria

Every AC below has a matching automated test that passes:

- AC-12.3 (light and dark themes and contrast verified on the showcase page)
- AC-13.2, 13.3, 13.5, 13.6, 13.7
- AC-13.12 (text changes by editing only the locale files)

## Out of scope

- AC-12.1, 12.2, 12.4, 12.5, 12.6 need the site and admin pages to verify and belong to W3
- Feature pages of site and admin
- Choosing the component library: decided by the owner (shadcn/ui, see `fr-12-ui.md`)

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
