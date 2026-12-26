# Development plan

This document explains "how"; the spec explains "what". The spec is in `docs/spec/README.md`.

## 1. Repo layout

```
/
├── CLAUDE.md
├── docs/            spec, plan, tasks
├── data/            gallery data (JSON, public through git)
│   ├── index.json   summary file generated at build time
│   ├── photos-YYYY.json
│   ├── photos-unknown.json   photos without an EXIF date (W4.91)
│   ├── ledger.jsonl
│   ├── config.json
│   ├── aliases.json
│   └── .sync-state.json
├── tests/fixtures/  small test images (no real personal photos)
├── e2e/             Playwright end-to-end tests
├── locales/         zh-TW.json, en.json (workspace package)
├── packages/
│   ├── shared/      types, zod schemas, JSON read and write, tag normalization, md5
│   ├── cli/         upload and sync commands
│   ├── ui/          Tailwind tokens and React components
│   ├── admin/       local admin tool (Fastify API plus React UI)
│   └── site/        public site
└── .github/workflows/
```

## 2. Dependencies and parallel order

```
shared ──┬─> cli ───────────────┐
         ├─> admin(core) ─> admin(ui)
         └─> site <── ui <── locales
                          └─> sync(cli) needs the data contracts of cli and admin
```

- `shared` is finished first and its contract frozen; only then can the rest run in parallel.
- `cli`, `ui + locales` and `admin core` have no overlapping directories and can run at the same time (wave 2).
- `site` and `admin ui` depend on `ui` and run at the same time (wave 3).
- `sync` depends on `cli` and the data contract and is the easiest to get wrong, so it uses a strong model and tests first (wave 4). The photo page reserves slot components in wave 3, so `sync` and the deploy, comments and map task each fill their own directories and can run in parallel. Wave 3.1, inserted after the owner saw the wave 3 site and admin tool, aligns the admin with the site (shared header, dark mode), adds the EXIF shooting summary, lazy thumbnails and a local preview with placeholder images, before wave 4 builds on that layout. Waves 4.1 and 4.2, inserted after the owner tried the demo before W5, carry the owner's UI requests (titles, header without navigation, "recently added" as the default sort, a dark Evangelion-style map, chips that keep their height, the public checkbox) plus the common tags list and downloads on by default. Wave 4.1 holds the pieces the others build on and that do not overlap (the common tags schema in shared, the ui package additions, the upload default in cli); wave 4.2 then changes the site and the admin tool in parallel. Wave 4.3 adds an EXIF table to the site's photo page at the owner's request, below the tags, keeping the two summary lines; it reuses the stored fields only (no shared or cli change), with the ui package exporting the per-field formatters the shooting summary is built from, so the table and the summary always read the same. Wave 4.5 makes the photo page show the blurred small image until the large one has loaded, at the owner's request; the change sits in the ui photo page frame and the site photo page, with no data change. Wave 4.6 adds a row of year chips under the tag bar so the owner can browse by the year a photo was taken; it reuses the stored `year` (no year in `tags`), and index.json gains `undatedYears` so photos without an EXIF date sit under "Unknown year" instead of the year of their file time. Wave 4.7 removes the "Filter" button and side panel from the site and the admin tool at the owner's request: the site keeps only tags, year and sort (the camera, lens and license filters and the site's common tags list go), and the admin tool moves year, no tags and hidden into a year row like the site's; the two tasks touch separate packages and run in parallel. Wave 4.8 adds a collapsible photo calendar (photos per day, GitHub-contribution style) under the year row at the owner's request, and a day filter (`date=YYYY-MM-DD`) when a day is chosen; the day counts are computed in the site from the year file of the shown year, loaded when the calendar opens, so there is no shared or data change; the five level colors are new ui design tokens. Wave 4.9 redesigns the not-found page at the owner's request, after a preview on the real site: the wall's tag, sort and year rows on top (the same components, unchanged), a small pixel camera drawn and animated with d3 (`d3-selection` and `d3-timer`, added on their own in a dependency PR and loaded lazily), and the carried filters as chips that drop a filter and go back to the wall; it needs wave 4.8 merged, so the date filter is carried too. Wave 4.91 (4.10 would read as 4.1) takes the photos without an EXIF date out of the year they only got from their file time, at the owner's request: they lose `year`, move to `data/photos-unknown.json` with a one-off cli migration, are counted by index.json's `undatedCount` instead of under a year, come first in both date sorts and show their date as "Unknown"; dating one in the admin tool moves it to its year file. It changes the shared contract, so it is one strong task across shared, cli, admin and site. Wave 4.92 adds a filing status to the admin tool at the owner's request, toward the goal that every photo belongs to a tag: a photo with at least one tag is "Filed", one without is "Unfiled" (the EXIF year does not count); it is derived from `tags`, shown as a badge on unfiled thumbnails, a progress count and two filter chips that replace "Untagged", so only the admin UI and locales change. Wave 4.93 redesigns the admin tool at the owner's request (2026-12-26), after a proposal checked against the real data: on a 1440 px screen the Unfiled, Unknown year and Hidden chips sat outside the visible part of the year row, and the single edit panel was twice as tall as the window. The filters move into one sidebar that starts with what is left to organize, the wall is grouped by day so one event can be selected at once, both edit panels put tags first and fold the rest, and the save dialog merges identical changes. All parts share `App.tsx`, so it is one strong task; only the admin UI, its tests and locales change. Wave 4.94 starts the redesign of the site (approved 2026-12-26), in three waves: home filters (4.94), photo page (4.95), phones (4.96). On the home page 20 of the 26 tags have no photo in 2026, the year shown first, so most chips led to an empty wall, and three rows of filters took about 185 px. The year becomes a menu, the chips are the shown year's tags with that year's counts, every other tag sits in one menu that switches to all years, and sort and calendar join the same row. The counts come from the year file the page already loads, so no data format changes; only the site, its tests and locales change. Wave 4.95 does the photo page: the position in the wall's result, previous and next over the sides of the photo, a one-line EXIF summary with the full table folded, and a strip with the other photos of the same day (moved from the wishlist into this wave by the owner on 2026-12-26). The page reads only files it already loads; the photo page frame in `ui` gets places for the side buttons and the strip. Wave 4.96 does the phone layout: a 56 px header with one menu instead of three rows, the year menu and scrolling tag chips instead of two menus, captions under the photos, and the photo page's toolbar in place of the header. It adds one menu component to `ui`. Wave 4.97 adds the view count of FR-16 (owner request and decisions of 2026-12-26): a small Cloudflare Worker with a D1 database in the new package `packages/counter`, and the count under the photo page's title. The two tasks share only the contract in FR-16, so they run at the same time once 4.96 is merged. No data format and no upload step changes. Wave 4.98 adds the statistics page of FR-17 (owner request and decisions of 2026-12-27): a daily GitHub Actions run exports the counts to the branch `stats`, the site build joins them with the photo data into one file, and `/stats` shows a trend line and a ranked photo grid. The export, the build and the page share one new contract in `shared`, so it is one strong task.

## 3. Test strategy

| Level | Tool | Where |
|---|---|---|
| Unit tests | Vitest | shared (schemas, atomic writes, sorting, tags), cli (EXIF parsing, deduplication, year boundaries), admin (Undo, Redo, batches) |
| S3 mock | `aws-sdk-client-mock` | upload, copy, delete and list in cli and sync |
| Components and pages | Vitest plus Testing Library | ui components, site filter and sort logic |
| End to end | Playwright | site routing, 404 redirect, language switch; admin batch edit and save |
| Static checks | tsc, ESLint | types, `no-literal-string`, locale key consistency (custom script) |

Test data: `tests/fixtures/` holds about 10 small test images covering JPEG, PNG, WebP, TIFF, HEIC, a RAW file (to check it is skipped; RAW support is P2), no EXIF, corrupt EXIF, a time zone offset, GPS, and an original smaller than 2048 px. Fixtures never use real personal photos, so none end up in the public repo.

## 4. Main technical decisions

| Item | Decision | Notes |
|---|---|---|
| Build | Vite | One Vite project each for site and admin |
| State | Zustand | admin selection, batch operations and the Undo and Redo stacks |
| Routing | React Router | `/`, `/photo/<id>`, `/map`, 404; GitHub Pages redirects through 404.html |
| Masonry | Own shortest-column algorithm | Not CSS columns, so left-to-right sort order is kept |
| Virtual scrolling | Used in admin | 5000 thumbnails |
| i18n | i18next plus react-i18next | Locale files in `locales/`; CI checks key consistency |
| Resizing | sharp; `heic-convert` for HEIC | Owner decision before W2: `heic-convert` (pure JS, no system tool, testable in CI). RAW (exiftool embedded preview) is P2 |
| Component library | shadcn/ui (Radix plus Tailwind) in the ui package | Open question #11, decided before W2 |
| Sync | State snapshot comparison | See `fr-15-sync.md` |
| View count | Cloudflare Worker plus D1 | Owner decision of 2026-12-26; see `fr-16-view-count.md`. The only backend, and it holds no gallery data |

## 5. Technical details decided during implementation

- Share previews (P1): a static page per public photo generated at build time; build time must be checked first.

## 6. Cost control

- Development never touches real AWS, so it costs nothing.
- A task file carries only its own FRs and the data contract, so no agent rereads the whole spec.
- Strong models are used only for `shared`, `cli`, `admin core`, `sync` and the final review; the rest use cheaper models. Details in `docs/tasks/README.md`.
- Review happens once at the end of each wave; agents do not review each other back and forth.
