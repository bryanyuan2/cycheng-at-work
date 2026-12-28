# @gallery/site

The public gallery: thumbnail wall, tag bar, year row, sort menu, single photo pages and photo statistics (`/stats`).
React, React Router and Tailwind CSS, built with Vite as a static site for GitHub Pages.

## Commands

From the repo root:

- `npm run dev`: development server; serves `data/` at `<base>data/`
- `npm run demo`: local preview on synthetic data in `.cache/demo/site/data`, with placeholder images (`VITE_PLACEHOLDER_IMAGES=1`); `npm run demo:admin` does the same for the admin tool, in `.cache/demo/admin/`. The two can run at the same time and never touch `data/`.
- `npm run build`: production build into `packages/site/dist/`
- `npm run preview -w @gallery/site`: serves the build on port 4173
- `npm run e2e`: Playwright specs in `e2e/site/` (builds with synthetic data, then runs `vite preview`)

## Build-time configuration

All image and path settings come from environment variables at build time; `data/config.json` is not involved.

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_BASE_PATH` | `/` | The site's base path, for example `/gallery/` for `https://<user>.github.io/gallery/`. Vite `base`, the router `basename` and the redirect target in `404.html` all come from it. |
| `VITE_CDN_BASE_URL` | (none) | CloudFront origin, no trailing slash, for example `https://dxxxxxxxx.cloudfront.net`. Image URL = `VITE_CDN_BASE_URL + "/" + derivativeKey(size, id)` (`thumb/`, `medium/` or `large/`). Originals are never linked. |
| `VITE_PLACEHOLDER_IMAGES` | (none) | `1` replaces every resized image URL with a https://placehold.co/ image of the same size, labelled with the title or short id. Honoured only when `import.meta.env.DEV` is true (the dev server), so a production build drops it; set only by `npm run demo`. Placeholder URLs send photo titles to placehold.co. |
| `VITE_SITE_URL` | (none) | Site origin for share previews, for example `https://<user>.github.io`, no trailing slash. With `VITE_CDN_BASE_URL` also set, the build writes `dist/photo/<id>/index.html` for every public photo with Open Graph tags (absolute URLs, resized image only). Unset, no share pages are written. It is also the origin of the home page's `<link rel="canonical">`, `og:url` and `og:image`; unset, those tags are left out (the rest of the home metadata stays). |
| `VITE_GISCUS_REPO`, `VITE_GISCUS_REPO_ID`, `VITE_GISCUS_CATEGORY`, `VITE_GISCUS_CATEGORY_ID` | (none) | Giscus settings from https://giscus.app. All four are needed; when one is missing the comment area shows only its heading and sign-in hint. |
| `VITE_COUNTER_URL` | (none) | Address of the counter service (`packages/counter`), no trailing slash. Unset, the photo page shows no view count and sends no request to it. |
| `SITE_DATA_DIR` | `<repo>/data` | Data directory to publish (tests and e2e point it at synthetic data). |

The deploy workflow (`.github/workflows/deploy.yml`) sets these from GitHub Actions repository variables (`vars.*`).

## Home metadata and AI crawlers

`src/features/seo/` adds to the built `index.html` a static `<title>`, a meta description and Open Graph tags from the zh-TW `app.name` and `app.tagline` in `locales/zh-TW.json` (AC-8.71), and `<meta name="robots" content="noai, noimageai" />`, which every share page keeps. The home page's share image is `public/share-home.jpg` (1200 x 630); apps cache it by URL, so a new picture needs a new file name, set in `SHARE_IMAGE` of `home-meta.ts`. The home-only tags sit between `<!-- home-meta -->` markers and share pages drop them. The site is a project page, so a `robots.txt` here would be ignored: crawlers read only the domain root's.

## Site icon

`public/favicon.svg` is the drawing (16 x 16 grid); `public/favicon.ico` (16, 32, 48 px) and `public/apple-touch-icon.png` (180 px, opaque) are the same pixels enlarged, so change all three together (AC-8.84).

## Data step

The Vite plugin in `src/build/vite-plugin.ts` runs the data step (`src/build/data-step.ts`) before bundling:

- parses every `photos-YYYY.json` with `photosFileSchemaFor(year)` and `config.json` with the config schema;
- recomputes `buildIndex(public photos, config)` and fails the build when it differs from `data/index.json`;
- writes only `index.json`, `config.json` and `photos-YYYY.json` (hidden records removed) to `dist/data/`.
  `ledger.jsonl`, `.backup/`, `.sync-state.json`, `.cache/` and `aliases.json` are never copied.

`creatorName` and `creatorUrl` from `config.json` are also compiled into the bundle
(`virtual:site-config`), so a photo page needs only `index.json` and one year file. The site shows no
common tags: `common-tags.json` is neither bundled nor copied to `dist/data/` (the admin tool still uses it,
and `scripts/validate-data.mjs` checks it before the build when it exists).

## GitHub Pages deep links

GitHub Pages answers unknown paths with `404.html`. The build writes a `404.html` that redirects to
`<base>?p=<original path>`, and `src/main.tsx` restores the path with `history.replaceState` before the
router starts, so reloading `/photo/<id>` shows the photo page.

## Loading

- The default sort is "recently added" (no `sort` parameter); the date sorts are `sort=newest` and `sort=oldest`.
- With a date sort and no other filter, the first load is `index.json` plus the first year in the sort direction;
  scrolling to the end loads the next year.
- A tag filter or the "recently added" sort (so a plain visit to `/`), loads every
  year in parallel with progress; the wall appears once every year has answered, so it never reshuffles.
- A year filter loads only that year.
- `/photo/<id>` looks up `photoYears` in `index.json` and loads only that year.

## Resource hints

`src/features/preload/` adds to the built `index.html` a preconnect to the CDN, a modulepreload of the
zh-TW locale chunk and a preload of `data/index.json`; share pages add their year file and main image
(medium on phones, large elsewhere; AC-8.76, AC-8.77). A preload only helps when its URL and its `crossorigin` match the real request exactly, so
change both together. Rules and budgets: `docs/performance.md`.

## Slots for W4

- `src/features/download/DownloadSlot.tsx`: the download original button
- `src/features/comments/CommentsSlot.tsx`: the comment area
- `src/features/map/MapSlot.tsx`: the location map of the photo page

## Header

The header (`src/layout/Header.tsx`) is the shared `AppHeader` with no navigation: the app name
(`app.name`) is the only link and leads home. On phones the name may wrap to a second line.

## Dark map

`src/features/map/map.css` styles the map only under the `dark` class on `<html>`, so a theme switch
restyles an open map without a new map instance and the light theme keeps Leaflet's plain look. It uses
only the map tokens of `@gallery/ui` (`--map-base`, `--map-marker`, `--map-marker-stroke`, `--map-accent`,
`--map-frame`): a CSS filter darkens the OpenStreetMap tiles and tints them amber and orange, the marker
(Leaflet `className: "site-map-marker"`) is orange-red, and the zoom controls and attribution sit on the
near-black base with amber accents.
