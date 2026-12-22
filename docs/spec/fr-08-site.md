# FR-8 Public gallery site (P0)

> Priority: P0 · Milestone: M3 (map and share previews in M4) · Depends on: FR-5, FR-6, FR-12, FR-13, FR-14 · Main directory: site

**Requirements**

- Thumbnail wall with lazy loading and space reserved from width and height. Order follows the sort options of FR-8.1; there are no month group headings and no timeline.
- Combined filters: tags sit directly in the tag bar (P0); year, camera and lens are in the "Filter" panel to the right of the tag bar (P1); placement in FR-8.1. Filter state is synced to URL parameters.
- Single photo page: large image, previous and next, a one-line EXIF summary (date, camera, lens; missing fields are skipped), and below it a one-line shooting summary (focal length with its 35 mm equivalent, aperture, shutter speed, ISO, exposure compensation; missing fields are skipped, and the line is not shown when all are missing).
- Map view (Leaflet plus OpenStreetMap) (P1).
- Responsive layout, phone support.
- Photos marked hidden are not in the site output.
- Routing with React Router: home `/`, single photo `/photo/<id>`, a map page and a not-found page. URLs contain only the photo id, not the year; index.json maps ids to years, so opening a link first looks up the year, then loads only that year's JSON.
- Every public photo has a shareable permanent link: opening a photo from the wall goes to its single photo page and the URL changes accordingly; opening the link directly shows the same page; a copy link button is provided (the Web Share API when the device supports it).
- Opening or reloading a sub-path directly on GitHub Pages must work (handled with a 404.html redirect), with the site's base path set correctly.
- Local preview with sample data (development only): `npm run demo` starts the site and `npm run demo:admin` the admin tool on generated synthetic photos (written to the git-ignored `.cache/demo/`), with resized image URLs pointing to https://placehold.co/ images of each photo's size, labelled with the photo's title or short id, so the wall and photo pages show images without S3. The placeholder images are an opt-in setting of the dev server only: they are never in a production build, in automated tests or in end-to-end specs, which stay offline.
- Share previews for social and messaging apps (Open Graph title and image): a static page per public photo generated at build time (P1).

**Acceptance criteria**

- AC-8.1: The first load fetches only index.json (which already includes the featured tag settings merged at build time) and the first year JSON in the sort direction; scrolling to the end loads the next year. With a tag filter or the "recently added" sort, all years are loaded (in parallel per year, with progress shown). Counts next to tags come from index.json (all years). Precisely: date newest first loads the newest year in `photoYears`, oldest first the oldest year; a scroll sentinel coming into view loads the next year in that direction; a tag filter or "recently added" loads every year, one request per year in parallel.
- AC-8.2: With 5000 photos, over 20 consecutive filter changes in desktop Chrome, the p95 screen update time is under 200 ms (measured with the Performance API in a Playwright spec on the owner's machine; not asserted in CI). In addition, a unit test runs the filter-plus-sort function over 5000 synthetic photos for 20 changes in Node with p95 under 50 ms.
- AC-8.3: A URL with filter conditions can be shared, and the state `{tags, sort, year, camera, lens}` is fully restored after a reload: rendering at that URL shows exactly the photo ids the filter result gives, also after a re-mount.
- AC-8.4: The EXIF summary on the single photo page reads `<date> · <camera> · <lens>`, the date through `formatDate(takenAt, lang)`; a missing field is omitted together with its separator, never showing as a blank, an empty segment, `undefined` or `null` (all 8 present/absent combinations).
- AC-8.35: The shooting summary on the single photo page reads `<focal> · <aperture> · <shutter> · <ISO> · <bias>`, formatted by one shared function: focal `35 mm`, or `35 mm (52 mm equiv.)` / `35 mm（等效 52 mm）` when focalLength35 is present and differs; aperture `f/2.8`; shutter `1/250 s` below one second (denominator rounded) and `2 s` or `1.5 s` from one second up; ISO `ISO 400`; bias `+0.7 EV` or `-1.3 EV` with one decimal, omitted when it rounds to 0. A missing field is omitted with its separator, and with all fields missing the line is not rendered (tests: all present, each field missing alone, all missing, focalLength35 alone, both languages).
- AC-8.5: The build output (dist) contains no data of hidden photos (no file under `dist/` contains a hidden photo's id), and none of `ledger.jsonl`, `.backup`, `.sync-state.json`, `.cache`, `aliases.json` or the admin tool. The only data files copied are `index.json`, `photos-YYYY.json` without hidden records, and `config.json`.
- AC-8.6: On iOS Safari, Android Chrome and the main desktop browsers, all of these work with no console errors: open the thumbnail wall, apply a tag filter, open a single photo page from the wall, open a single photo link directly, switch language and theme.
- AC-8.7: Opening a photo from the wall changes the URL to `/photo/<id>`; previous, next and the browser back button behave correctly, and going back keeps the earlier filters and scroll position (the filter query is restored and `window.scrollTo` is called with the `scrollY` saved before opening; the real scroll position is checked in a Playwright spec).
- AC-8.8: Pasting a single photo link into a new tab or another device shows that photo and its EXIF summary directly, loading only index.json and that year's JSON.
- AC-8.9: Reloading a single photo page shows the page normally, with no GitHub Pages 404.
- AC-8.10: A link with an unknown id or to a hidden photo shows a friendly not-found page with a link back home.
- AC-8.11: The copy link button copies a complete working URL (including the site's base path).
- AC-8.34: After changing a photo's date taken so that its year changes, the old single photo link still opens the same photo.
- AC-8.12 (P1): Pasting a photo link into common messaging apps shows a preview with the photo's image and title.
- AC-8.30 (P1): The map view shows only photos with GPS; clicking a marker opens that photo; photos without GPS are not on the map.
- AC-8.31 (P1): With the "recently added" sort, photos are ordered by uploadedAt, newest first, ties by takenAt newest first and then by id; a record whose uploadedAt is missing or invalid (built without the schema in the test) sorts last and does not throw.
- AC-8.32 (P1): The "Filter" panel filters by year, camera and lens, combined with tag filters; conditions are written to the URL and restored after a reload.
- AC-8.38: With the placeholder setting on, the image URL of a resized image is `https://placehold.co/<w>x<h>?text=<label>` with that size's width and height from `sizes` and the URL-encoded label (title, else the first 8 characters of the id); with it off (the default) the URL is the CDN URL as before. A production `vite build` of the site contains no `placehold.co` string in `dist/`, no unit, component or end-to-end test requests placehold.co, and `npm run demo` / `npm run demo:admin` generate their data under `.cache/demo/` only (tests for the URL function, a dist scan and a demo data script test).
