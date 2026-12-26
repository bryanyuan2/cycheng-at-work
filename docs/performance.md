# Performance standard

The public site is measured with [Google Lighthouse](https://developer.chrome.com/docs/lighthouse/overview). This file holds the budgets, the loading rules that keep them, and the last audit. The admin tool runs on the owner's machine and has no budgets; its audit is in §6.

## 1. Budgets

`npm run lighthouse` fails when the median of its runs breaks one of these, for the wall (`/`) and for a photo page:

| Budget | Mobile | Desktop |
| --- | --- | --- |
| Performance score, at least | 90 | 95 |
| Accessibility score, at least | 95 | 95 |
| Best Practices score, at least | 95 | 95 |
| SEO score, at least | 90 | 90 |
| LCP in ms, at most | 3500 | 1500 |
| TBT in ms, at most | 200 | 150 |
| CLS, at most | 0.1 | 0.1 |

The goal for mobile LCP is 2500 ms, Google's "good" limit; 3500 is only the line that must not be crossed. When an improvement holds, lower the budget here and in `scripts/lighthouse/lib.mjs` together (a test compares them). Never raise one to make a change pass: the owner decides that.

CI does not run Lighthouse, because shared runners make its timings unreliable. CI does check the main script's size (at most 205000 bytes gzipped) and the resource hints, through the tests of AC-8.76.

## 2. How to measure

```
npm run lighthouse                                   # build from data/, wall and photo page, mobile and desktop, median of 3
npm run lighthouse -- --form mobile --runs 5         # one form factor, more runs
npm run lighthouse -- --url https://<user>.github.io/<repo>/   # the deployed site; --url can be repeated
```

- The local run serves the build with gzip and GitHub Pages' cache header, and generated images of the real pixel sizes from a stand-in CDN. It never touches AWS. Its photo page is one without a location, so map tiles and their network do not add noise.
- Run it with nothing else busy on the machine, and compare two versions on the same machine only. Scores move by a few points between runs; look at the metrics.
- Full reports are in `.cache/lighthouse/`; open one in the [Lighthouse viewer](https://googlechrome.github.io/lighthouse/viewer/).

## 3. Loading rules

1. **Keep the main script small.** A library that one page or one feature needs is loaded with `React.lazy` (as `LocationMap` and `PixelCamera` are), with a placeholder of the final size.
2. **No request chains.** A file that every visit needs is announced in `<head>` (`packages/site/src/features/preload/`), not found only after the script has run. Preload nothing that some visits do not use: it takes bandwidth from what they do use. The first year file is therefore not preloaded on the wall, as the URL's filters may ask for another.
3. **A hint must match the request.** The URL and `crossorigin` must be the same as in the real request, or the file loads twice: `crossorigin="anonymous"` for `fetch()`, none for a plain `<img>`.
4. **The main image comes first.** The large image of a photo page is never `loading="lazy"`. Wall thumbnails outside the request range of AC-8.36 are not requested.
5. **Reserve space** for everything that arrives late (images, map, comments), so CLS stays near 0.
6. **Third parties** (Giscus, OpenStreetMap, the view counter) load only where they are shown, never on the wall.
7. **Accessibility** counts too: a control's accessible name contains its visible text.

## 4. When to run it

- Before the PR of a site change that adds a dependency, adds or moves a request, or changes what shows before the first scroll. Put the table in the PR.
- After a deploy of such a change, once, on the live URL.
- Not for data, docs, admin or test changes.

## 5. Audit of 2026-12-26

Lighthouse 13.9.1, local build of the real `data/` (2219 photos), generated images, median of 3 runs.

Lighthouse's standard mobile and desktop settings (simulated throttling), before and after AC-8.76:

| Page | Performance | LCP | TBT | CLS |
| --- | --- | --- | --- | --- |
| Wall, mobile | 93 → 95 | 3230 → 2875 ms | 32 → 27 ms | 0.019 → 0.019 |
| Photo, mobile | 90 → 92 | 3528 → 3257 ms | 93 → 74 ms | 0 → 0 |
| Wall, desktop | 100 → 100 | 585 → 552 ms | 0 → 0 ms | 0 → 0 |
| Photo, desktop | 100 → 100 | 704 → 680 ms | 0 → 0 ms | 0 → 0 |

The photo page then took the 1024 px image on phones (AC-8.77, owner decision of 2026-12-26). Same local run with that change: photo on mobile **98, LCP 2197 ms**, 339 KB in total instead of 548; the other three rows stay the same within noise. The slowed-network table below was measured before it.

All versions scored Accessibility 100 and Best Practices 96; SEO was 100 on the wall and 91 on the photo page.

With the network really slowed down (`--throttling-method=devtools`, mobile), where the order of requests shows:

| Page | FCP | LCP |
| --- | --- | --- |
| Wall | 4145 → 3519 ms | 8327 → 6889 ms |
| Photo, opened from its link | 4103 → 4554 ms | 8287 → 4842 ms |

The photo page's first text comes about 0.45 s later, since its image now shares the connection with the script; the photo itself comes about 3.4 s sooner.

The main script went from 237 KB to 194 KB gzipped (Leaflet, 43 KB, moved out).

The deployed site, before AC-8.76 and AC-8.77 were merged (`--url`, median of 3, comments blocked by the network it was measured from):

| Page | Performance | Accessibility | Best Practices | SEO | LCP | TBT |
| --- | --- | --- | --- | --- | --- | --- |
| Wall, mobile | 92 | 100 | 96 | 100 | 3231 ms | 42 ms |
| Wall, desktop | 99 | 100 | 96 | 100 | 711 ms | 0 ms |
| Photo, mobile | 84 (fails) | 100 | 96 | 91 | 4368 ms (fails) | 126 ms |
| Photo, desktop | 99 | 100 | 96 | 91 | 993 ms | 0 ms |

The photo page fails on mobile because of its image: the real 2048 px file was 396 KB, larger than the generated ones of the local run. Measure it again after the deploy.

### Known and open

| Finding | State |
| --- | --- |
| Photo page, "Improve image delivery" | Fixed on phones (AC-8.77). Open on desktop (about 240 KB in the local run): the 2048 px image is kept there for detail, by spec. |
| Photo page, no meta description (SEO 91) | Open, owner decision: AC-8.71 says share pages have none. |
| `favicon.ico` 404 in the console (Best Practices 96) | Open: the site declares no icon, so the browser asks the domain root, which has none (confirmed on the deployed site). An icon needs a design from the owner. |
| Accessible name without the visible text: the language button, and the phone tag and year buttons with their counts | Open: the names are fixed by the spec (AC-8.74, AC-8.75), so this is a feature change. |
| Cache lifetime of 10 minutes on scripts and data | Cannot be changed on GitHub Pages. The images on CloudFront are cached for a year. |
| "Reduce unused JavaScript" (about 97 KB) | Accepted: mostly react-dom, zod (rule 1 of `CLAUDE.md`) and i18next, all used after the first paint. |

## 6. Admin tool audit of 2026-12-26

Requested by the owner after the redesign of W4.93. The admin listens on 127.0.0.1 only (AC-7.1), so no phone and no slow network ever loads it: its Performance score, which simulates such a network, is information, not a goal. Accessibility and Best Practices count as they do for the site.

To repeat it: remove `packages/admin/dist` (the tool builds its page only when there is none), run `npm run admin`, then `npm run lighthouse -- --url <the printed address> --form desktop`.

Lighthouse 13.9.1, production build, a copy of the real `data/` (2219 photos), generated thumbnails, median of 3 runs, before and after the fixes below:

| Form | Performance | Accessibility | Best Practices | SEO | LCP (simulated) | TBT |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop | 96 → 96 | 99 → 100 | 96 → 100 | 91 → 91 | 1366 → 1360 ms | 0 → 1 ms |
| Mobile | 75 → 75 | 98 → 100 | 96 → 100 | 91 → 91 | 7431 → 7399 ms | 104 → 110 ms |

Without simulated throttling, as the owner sees it, LCP went from about 345 to 305 ms (median of 9 loads, two rounds). The wall, single edit, batch edit, tag management and save views, in both languages and both themes, all score Accessibility 100 (snapshot mode, 1350 px wide).

| Finding | State |
| --- | --- |
| Headings skipped from `h1` to `h3` on the wall | Fixed: day and sidebar headings are `h2`. |
| `favicon.ico` 404 in the console | Fixed: the page declares an empty icon. |
| Thumbnails at the top were `loading="lazy"` | Fixed: the wall is virtual, so what is in the DOM loads at once. |
| Data requested only after the locale file and the first render | Fixed: `startLoad` requests it as soon as the script runs. |
| Uncompressed responses (1.7 MB of JSON, 640 KB of script) | Accepted: loopback has no bandwidth to save. Compression would raise the simulated score, not the real speed. |
| Accessible name of the language button without its visible text | Open, as on the site (§5): shared `AppHeader`. |
| No meta description (SEO 91) | Accepted: no search engine can reach the page. |
