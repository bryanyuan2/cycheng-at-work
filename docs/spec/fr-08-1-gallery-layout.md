# FR-8.1 Thumbnail wall page layout (P0)

> Priority: P0 · Milestone: M3 · Depends on: FR-8, FR-12 · Main directories: site, ui

The layout follows [Tailkits UI Gallery 2 (masonry)](https://tailkits.com/ui/v2/gallery/2/). Gallery 2 is one of Tailkits' free items and, according to its license page, MIT licensed, so its code can be used and changed directly; the license notice must be kept and the source credited in the repo's third-party license file. Paid Tailkits items must not go into a public repo, so this project uses free items only.

**Layout (top to bottom)**

1. Header: site name (a link home), language menu and theme menu. There is no main navigation: the site name is the only way home from the header (W4.2).
2. Tag bar: between the header and the photo area, holding featured tags as quick filters; the sort menu sits at the far right of the same row, above the right edge of the photo area.
3. Photo area: photos start directly below the tag bar, with no title, description or call-to-action block.

**Requirements**

- The photo area uses a masonry layout that keeps each photo's original aspect ratio, with no cropping or distortion. Columns follow the width: 2 on phones, 3 on tablets, 4 or more on desktop.
- Placement must follow the sort order: left to right, each photo going into the currently shortest column, instead of filling one column top to bottom, so the reading order stays right after the sort changes.
- Each photo is a rounded thumbnail; on hover (always on touch devices) it shows the title (for an untitled photo, the first 8 characters of its id, AC-8.49) and date taken; clicking it opens the single photo view.
- The first tag bar item is "All", followed by featured tags, each with its photo count; the tag list and counts come from index.json.
- Tags can be multi-selected; with several tags selected, only photos having all of them are shown.
- Featured tags are ordered by usage, most used first, showing at most 8 by default (adjustable with featuredLimit). The owner can set the tags to show and their order in the featuredTags field of the site settings file (data/config.json); when set, it takes precedence, otherwise usage counts decide. Other tags go into a "More" menu (P1).
- At phone width the tag bar scrolls horizontally without wrapping, the page itself has no horizontal scrollbar, and the sort menu stays at the right of the same row.
- Sort options: recently added (by uploadedAt; the default since W4.2); date taken, newest first; date taken, oldest first. The default sort is left out of the URL, so a URL without `sort` means recently added and the date sorts are written as `sort=newest` or `sort=oldest`.
- Tag selection and sort are synced to URL parameters, shareable and restored after a reload.
- Thumbnails load lazily with space reserved from width and height: only thumbnails inside the visible area or within one viewport height below it are requested; the rest keep their reserved space with no image request until scrolling brings them within that distance. The site decides this itself (an IntersectionObserver or the same position calculation), not the browser's `loading="lazy"`, and the rule is the same for any number of photos. The screen update after filtering or sorting takes under 200 ms (measured as in AC-8.2).
- When no photo matches, an empty state shows the current conditions and a "Clear filters" button.
- Tag chips and the sort menu are ui package components (FR-12), built with Tailwind CSS.

**Acceptance criteria**

- AC-8.13: Header, tag bar and photo area are stacked top to bottom, with no other title or description block above the photo area.
- AC-8.14: The sort menu is at the far right of the tag bar's row; at phone width it stays at the right of the same row and is not pushed off screen by tags.
- AC-8.15: Selecting one tag shows only photos with that tag, and (once all years are loaded) the result count matches the count shown next to the tag; selecting a second tag shows photos that have both tags.
- AC-8.16: Clicking "All" clears every tag filter.
- AC-8.17: After changing the sort, photo i of the first 8 goes into the column with the smallest accumulated height (ties: lowest column index) in the chosen order; for 8 photos of given aspect ratios the layout function returns the expected column per photo, and the DOM order equals the data order.
- AC-8.18: Photos in the masonry keep their original aspect ratio, with no cropping or distortion.
- AC-8.19: Phone (about 375 px wide), tablet and desktop widths show 2, 3 and 4 columns, and the page has no horizontal scrollbar.
- AC-8.20: Tag and sort state are written to the URL; opening that URL or reloading shows the same state.
- AC-8.21: When nothing matches, an empty state with a clear filters button is shown; clicking it brings back all photos.
- AC-8.22: The tag bar and sort menu work with Tab, Enter or Space and the arrow keys; a selected tag chip has `aria-pressed="true"` and a non-color marker (a check icon; no underline since W4.1, see AC-12.9) that an unselected chip lacks, and the selected sort item has `aria-checked="true"` and a check icon.
- AC-8.36: With 5000 synthetic photos at a 1280×800 desktop viewport, the thumbnail requests after the first load are exactly those of photos whose box intersects 0 to 1600 px from the top of the photo area (the viewport plus one viewport height); after scrolling the photo area to position Y and waiting for loads, every thumbnail request made is for a photo intersecting Y to Y + 1600 px, and no request is made for a photo outside every range scrolled through (Playwright spec recording requests; positions from `data-photo-id` boxes).
- AC-8.37: A photo whose thumbnail has not loaded yet already has its final size and position: the box of a chosen photo measured before its image loads equals the box measured after it loads, and the page height does not change when images load.
- AC-8.42: The default sort is "recently added": the home page without a `sort` parameter orders photos as AC-8.31 and the sort menu shows "recently added" checked; choosing a date sort writes `sort=newest` or `sort=oldest` to the URL, and choosing "recently added" removes the parameter. Clicking a tag on the single photo page returns to the wall with that tag and the sort the wall had when the photo was opened (from the wall's saved filters); when the photo page was opened directly, the default sort is used. Previous and next on a photo page opened directly follow the default sort.
