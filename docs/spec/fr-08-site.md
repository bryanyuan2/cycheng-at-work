# FR-8 Public gallery site (P0)

> Priority: P0 · Milestone: M3 (map and share previews in M4) · Depends on: FR-5, FR-6, FR-12, FR-13, FR-14 · Main directory: site

**Requirements**

- Thumbnail wall with lazy loading and space reserved from width and height. Order follows the sort options of FR-8.1; there are no month group headings and no timeline.
- Combined filters: tags sit directly in the tag bar (P0); year, camera and lens are in the "Filter" panel to the right of the tag bar (P1); placement in FR-8.1. Filter state is synced to URL parameters.
- Single photo page: large image, previous and next, a one-line EXIF summary (date, camera, lens; missing fields are skipped).
- Map view (Leaflet plus OpenStreetMap) (P1).
- Responsive layout, phone support.
- Photos marked hidden are not in the site output.
- Routing with React Router: home `/`, single photo `/photo/<id>`, a map page and a not-found page. URLs contain only the photo id, not the year; index.json maps ids to years, so opening a link first looks up the year, then loads only that year's JSON.
- Every public photo has a shareable permanent link: opening a photo from the wall goes to its single photo page and the URL changes accordingly; opening the link directly shows the same page; a copy link button is provided (the Web Share API when the device supports it).
- Opening or reloading a sub-path directly on GitHub Pages must work (handled with a 404.html redirect), with the site's base path set correctly.
- Share previews for social and messaging apps (Open Graph title and image): a static page per public photo generated at build time (P1).

**Acceptance criteria**

- AC-8.1: The first load fetches only index.json (which already includes the featured tag settings merged at build time) and the first year JSON in the sort direction; scrolling to the end loads the next year. With a tag filter or the "recently added" sort, all years are loaded (in parallel per year, with progress shown). Counts next to tags come from index.json (all years).
- AC-8.2: With 5000 photos, over 20 consecutive filter changes in desktop Chrome, the p95 screen update time is under 200 ms (measured with the Performance API).
- AC-8.3: A URL with filter conditions can be shared, and the state is fully restored after a reload.
- AC-8.4: The EXIF summary on the single photo page is formatted correctly; missing fields never show as blanks or undefined.
- AC-8.5: The build output (dist) contains no data of hidden photos, and no ledger, backups or admin tool.
- AC-8.6: On iOS Safari, Android Chrome and the main desktop browsers, all of these work with no console errors: open the thumbnail wall, apply a tag filter, open a single photo page from the wall, open a single photo link directly, switch language and theme.
- AC-8.7: Opening a photo from the wall changes the URL to `/photo/<id>`; previous, next and the browser back button behave correctly, and going back keeps the earlier filters and scroll position.
- AC-8.8: Pasting a single photo link into a new tab or another device shows that photo and its EXIF summary directly, loading only index.json and that year's JSON.
- AC-8.9: Reloading a single photo page shows the page normally, with no GitHub Pages 404.
- AC-8.10: A link with an unknown id or to a hidden photo shows a friendly not-found page with a link back home.
- AC-8.11: The copy link button copies a complete working URL (including the site's base path).
- AC-8.34: After changing a photo's date taken so that its year changes, the old single photo link still opens the same photo.
- AC-8.12 (P1): Pasting a photo link into common messaging apps shows a preview with the photo's image and title.
- AC-8.30 (P1): The map view shows only photos with GPS; clicking a marker opens that photo; photos without GPS are not on the map.
- AC-8.31 (P1): With the "recently added" sort, photos are ordered by uploadedAt, newest first; photos without uploadedAt come last.
- AC-8.32 (P1): The "Filter" panel filters by year, camera and lens, combined with tag filters; conditions are written to the URL and restored after a reload.
