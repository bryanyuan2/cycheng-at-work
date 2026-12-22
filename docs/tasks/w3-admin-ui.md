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
- `docs/spec/data-model.md`

## Editable directories

- `packages/admin/ui/`
- Root-level configuration of `packages/admin/`: vite configuration, entry page, and the `npm run admin` start script (starts the API and UI together through `createServer()` and opens the browser); not `server/`, `core/`, `test/` of server and core, or the server and core dependencies in `package.json` (added by w2-admin-core)
- `locales/` (additions only under the `admin.` prefix)

## Do not modify

- `packages/admin/server/`, `packages/admin/core/`, `packages/shared/`

## Deliverables

- Virtual-scrolling thumbnail wall; click, Ctrl or Cmd to add, Shift for a range, drag to box-select, select all current filter results
- Single and batch edit panels (with tag counts such as 12/30), tag management
- Diff preview before saving, unsaved changes warning, keyboard shortcuts
- Confirmation warning for downloads with GPS

## Done criteria

Every AC below has a matching automated test that passes:

- AC-7.4 (UI), AC-7.10 (shortcuts)
- AC-12.4 (edit panel does not break), AC-12.5 (adding tags with the keyboard)
- manual: AC-7.2 (scrolling at 50 fps, listed in w5-verify; here only an automated check of virtual scrolling)
- AC-8.29, AC-8.33 (GPS warning and batch confirmation)
- AC-13.11

## Out of scope

- Changes to the API and data layer

## Checklist

- [ ] `npm run lint` and the type check pass
- [ ] No changes outside "Editable directories"
