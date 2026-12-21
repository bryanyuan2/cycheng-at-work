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

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories"

## Result

AC to test mapping (`packages/ui/test/`):

- AC-12.3: `theme.test.tsx` (WCAG AA 4.5:1 for every token pair in light and dark, read from `tokens.css`; theme provider; resolved theme), `showcase.test.tsx`
- AC-13.2, 13.3, 13.5, 13.7, 13.12: `i18n.test.tsx`
- AC-13.6: `i18n.test.tsx` (formatters, including the time zone case)

Verify (wave 2): typecheck PASS, lint PASS, test PASS (118), locales PASS. ac-coverage lists only ACs owned by other W2 tasks as missing; none of this task's.

Files changed: `packages/ui/` (package.json, vitest.config.ts, `src/i18n/`, `src/theme/`, `src/components/`, `src/styles/tokens.css`, `src/showcase/`, `test/`), `locales/{zh-TW,en}.json` (`ui.showcase.*` keys), root `package-lock.json`.

Decisions and notes:

- Dependencies added to `@gallery/ui` (none were installed): react, react-dom, i18next, react-i18next, Radix (dialog, dropdown-menu, checkbox, toast, slot), class-variance-authority, clsx, tailwind-merge, tailwindcss; dev: Testing Library, jsdom (needed as the DOM environment), @types/react.
- Zh-TW is always loaded because it is the fallback; en loads on demand.
- Tailwind is installed and tokens are a v4 `@theme` CSS file, but no build or purge is configured here (apps own that, AC-12.6 is W3).
- The showcase is a `Showcase` component exported from the ui package; mounting it on a route or dev page is left to the apps.
