# AC tracking table

The Status column is updated after each wave (`node scripts/set-ac-status.mjs --wave N`). When task files or the spec change, regenerate with `node scripts/gen-ac-status.mjs` (statuses are kept).

Verification: auto is an automated test; manual means real devices or real GitHub, verified by the owner; real-aws means real AWS, verified by the owner. Several owner tasks mean either mock and real verification in layers, or a data layer half and a UI half (see rule 8 in `docs/tasks/README.md`).

Status values: todo, auto-pass, manual-pass, waived.

| AC | Summary | Verification | Owner tasks | Status |
|---|---|---|---|---|
| AC-1.1 | After a run over 50 test photos, S3 has the originals and every size, the galler | auto | w2-cli | auto-pass |
| AC-1.2 | Running the same folder again adds 0 photos and skips 50 as duplicates, with no  | auto | w2-cli | auto-pass |
| AC-1.3 | --dry-run makes no S3 writes and changes no local data file, and lists what woul | auto | w2-cli | auto-pass |
| AC-1.4 | Killing the program mid-upload and running it again completes the remaining phot | auto | w2-cli | auto-pass |
| AC-1.5 | A single failed photo does not stop the batch; it is recorded as failed and can  | auto | w2-cli | auto-pass |
| AC-1.6 | Unsupported formats (including video and GIF) are listed under "skipped as unsup | auto | w2-cli | auto-pass |
| AC-1.7 | Running --force, --regen-thumbs --ids and --refresh-meta once each: --force crea | auto | w2-cli, w3.1-exif-cli, w5-verify | auto-pass |
| AC-2.1 | Each supported format has at least one test file, and each produces all three si | auto | w2-cli | auto-pass |
| AC-2.2 | For the committed synthetic fixture tests/fixtures/heic-display-p3.heic (Display | auto | w2-cli | auto-pass |
| AC-2.5 | Checked with exiftool, the resized images of all three sizes contain no GPS and  | auto | w2-cli | auto-pass |
| AC-2.6 | Originals in S3 have the right Content-Type, and a re-downloaded original has th | auto | w2-cli | auto-pass |
| AC-2.7 | A RAW file (any extension in the RAW row above) is listed under "skipped as unsu | auto | w2-cli | auto-pass |
| AC-3.1 | A file with the same content but a different name is recognized as already proce | auto | w2-cli | auto-pass |
| AC-3.2 | A photo deleted in the admin tool (status ignored) is not uploaded again when pu | auto | w2-cli | auto-pass |
| AC-3.3 | The ledger contains no absolute local path. | auto | w2-cli | auto-pass |
| AC-3.4 | Simulating an interruption after the S3 upload finished but before the ledger wa | auto | w2-cli | auto-pass |
| AC-4.1 | The output EXIF object contains only the fields above; missing fields are omitte | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.2 | The date taken is read in the order DateTimeOriginal, CreateDate, file modificat | auto | w2-cli, w3.1-exif-cli, w4.91-undated-file | auto-pass |
| AC-4.3 | A photo with a time zone offset keeps the full offset; one without stores local  | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.4 | year is the year in local time. Test case: the year of 2024-12-31T23:30:00-05:00 | auto | w1-shared, w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.5 | width and height are the actual size after rotation in the resizing pipeline. | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.6 | GPS coordinates are rounded to 3 decimal places. | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.7 | When EXIF is corrupt or missing, the photo is still processed and does not fail  | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.8 | A photo with GPS records only the reduced coordinates (lat, lng); no external ge | auto | w2-cli, w3.1-exif-cli | auto-pass |
| AC-4.9 | For a fixture whose EXIF holds FocalLength 35, FocalLengthIn35mmFilm 52, FNumber | auto | w3.1-exif-cli | auto-pass |
| AC-4.10 | A shooting value that is not finite, that is ≤ 0 after rounding (any field but e | auto | w3.1-exif-cli, w5-verify | auto-pass |
| AC-4.11 | A photo whose EXIF has neither DateTimeOriginal nor CreateDate is recorded with  | auto | w4.91-undated-file | auto-pass |
| AC-5.1 | With 5000 records, data/index.json and data/photos-\*.json together are at most  | auto | w1-shared | auto-pass |
| AC-5.2 | A photo that was not changed produces an empty git diff after saving again. | auto | w1-shared, w4.91-undated-file | auto-pass |
| AC-5.3 | Data that does not match the schema is refused with a clear error message. | auto | w1-shared, w4.6-year-row, w4.91-undated-file | auto-pass |
| AC-5.4 | With data that mixes values with and without time zone offsets, the sort order s | auto | w1-shared | auto-pass |
| AC-5.5 | commonTagsSchema accepts an array of normalized tags without duplicates and reje | auto | w4.1-shared | auto-pass |
| AC-5.6 | buildIndex writes undatedCount and counts undated photos under no year: for phot | auto | w4.6-year-row, w4.91-undated-file | auto-pass |
| AC-5.7 | A one-off migration (the cli subcommand migrate-undated: npm run start -w @galle | auto | w4.91-undated-file | auto-pass |
| AC-6.1 | An anonymous, unsigned request for an original's URL (the originals/ path) gets  | real-aws | w2-cli, w5-verify | manual-pass |
| AC-6.2 | Resized image URLs can be fetched anonymously, and the response headers carry th | real-aws | w2-cli, w5-verify | manual-pass |
| AC-6.3 | An AWS Budgets alert exists and one notification test has been done. | real-aws | w5-verify | todo |
| AC-6.4 | No AWS key can be found in the repo or its commit history. | auto | w2-cli | auto-pass |
| AC-6.5 | The downloads/ path holds only photos whose downloadable is true; the downloads/ | real-aws | w4-sync, w5-verify | manual-pass |
| AC-6.6 | Accessing a resized image, a download copy or an original directly through the S | real-aws | w2-cli, w5-verify | manual-pass |
| AC-6.7 | Browsing the thumbnail wall and a single photo page on the deployed site shows n | real-aws | w4-sync, w5-verify | todo |
| AC-6.8 | .gitignore lists .cache/, data/.backup/, .env and credential files; git ls-files | auto | w2-cli | auto-pass |
| AC-6.9 | After reprocessing one photo with --force and moving its date taken to another m | auto | w2-cli, w4.91-undated-file | auto-pass |
| AC-6.10 | Simulating an interruption after the S3 upload succeeded but before the photo re | auto | w2-cli | auto-pass |
| AC-7.1 | The service binds only to 127.0.0.1; other machines on the same network cannot c | auto | w2-admin-core | auto-pass |
| AC-7.2 | With 5000 photos loaded, the DOM holds at most 200 elements matching [data-testi | manual | w3-admin-ui, w4.93-admin-redesign, w5-verify | todo |
| AC-7.3 | After selecting 30 photos, adding a tag in a batch and saving, those 30 records  | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.4 | The batch panel shows tag counts correctly, and clicking a tag adds it to or rem | auto | w2-admin-core, w3-admin-ui, w4.2-admin, w4.93-admin-redesign | auto-pass |
| AC-7.5 | Every batch operation can be undone and redone; after undo, the data is exactly  | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.6 | After renaming or merging a tag, every photo is updated and no old tag remains. | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.7 | Saving is atomic (write a temp file, then rename); before saving, a backup goes  | auto | w1-shared, w2-admin-core, w4.2-admin | auto-pass |
| AC-7.8 | With the network disconnected, the tool starts and editing and saving work. | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.9 | After deleting a photo in the tool, the ledger status of its MD5 is ignored and  | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.10 | The diff preview before saving lists every changed field (in its folded full dif | auto | w2-admin-core, w3-admin-ui, w4.2-admin, w4.93-admin-redesign | auto-pass |
| AC-7.11 | Entering an alias tag (for example trip from the alias list) and saving writes t | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.12 | A request to the local API from another page in the browser (not the tool's own  | auto | w2-admin-core, w4.2-admin | auto-pass |
| AC-7.13 | The admin read-only EXIF section shows the EXIF summary (AC-8.4) and the shootin | auto | w3.1-ui, w4.2-admin, w4.3-exif-table, w4.93-admin-redesign | auto-pass |
| AC-7.14 | The admin tag filter is the sidebar's tag section (rewritten, owner decision 202 | auto | w3.1-ui, w4.2-admin, w4.7-admin-year-row, w4.92-filed-status, w4.93-admin-redesign | auto-pass |
| AC-7.15 | The admin header shows admin.title (「cycheng-at-work 工作相片管理」 in zh-TW, "cycheng- | auto | w4.2-admin | auto-pass |
| AC-7.16 | With data/common-tags.json holding tags of different counts, one tag with 0 phot | auto | w4.2-admin, w4.7-admin-year-row, w4.93-admin-redesign | auto-pass |
| AC-7.17 | Adding a common tag through the add control of the tag management dialog (an exi | auto | w4.2-admin, w4.93-admin-redesign | auto-pass |
| AC-7.18 | The single edit panel and the batch panel each have a section admin.tags.suggest | auto | w4.2-admin, w4.93-admin-redesign | auto-pass |
| AC-7.19 | The single edit panel's visibility control is a checkbox labelled 公開 / Public th | auto | w4.2-admin, w4.7-admin-year-row, w4.93-admin-redesign | auto-pass |
| AC-7.20 | With data/common-tags.json holding two tags, the page with no photo selected has | auto | w4.2-admin, w4.7-admin-year-row, w4.93-admin-redesign | auto-pass |
| AC-7.21 | The sidebar (a navigation named admin.sidebar.label; rewritten, owner decision 2 | auto | w4.7-admin-year-row, w4.91-undated-file, w4.92-filed-status, w4.93-admin-redesign | auto-pass |
| AC-7.22 | The admin tool reads photos-unknown.json with the year files: its photos are lis | auto | w4.91-undated-file, w4.93-admin-redesign | auto-pass |
| AC-7.23 | Clearing the date taken field of a dated photo (owner decision 2026-12-24) and s | auto | w4.91-undated-file, w4.93-admin-redesign | auto-pass |
| AC-7.24 | Filing status (W4.92). With fixture photos of which some have tags and some have | auto | w4.92-filed-status, w4.93-admin-redesign | auto-pass |
| AC-7.25 | Wall grouping (W4.93). Photos of three days and undated ones are shown newest da | auto | w4.93-admin-redesign | todo |
| AC-7.26 | Sidebar search and small screens (W4.93). Typing in the field admin.sidebar.sear | auto | w4.93-admin-redesign | todo |
| AC-7.27 | Batch panel rows (W4.93). With selected photos of which some are public, some do | auto | w4.93-admin-redesign | todo |
| AC-7.28 | Single edit panel (W4.93). The panel shows, in this order, the photo's preview i | auto | w4.93-admin-redesign | todo |
| AC-7.29 | Save summary (W4.93). After adding one tag to 3 photos, hiding 2 photos and chan | auto | w4.93-admin-redesign | todo |
| AC-8.1 | A wall URL without year means every year (owner decision of 2026-12-26, AC-8.68; | auto | w3-site, w4.2-site, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.91-undated-file, w4.94-home-filters | auto-pass |
| AC-8.2 | With 5000 photos, over 20 consecutive filter changes in desktop Chrome, the p95  | auto | w3-site, w5-verify | auto-pass |
| AC-8.3 | A URL with filter conditions can be shared, and the state {tags, sort, year} is  | auto | w3-site, w4.2-site, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar | auto-pass |
| AC-8.4 | The EXIF summary (exifSummary from @gallery/ui, shown in the admin's read-only E | auto | w3-site, w3.1-ui, w4.3-exif-table | auto-pass |
| AC-8.5 | The build output (dist) contains no data of hidden photos (no file under dist/ c | auto | w3-site, w4.2-site, w4.91-undated-file | auto-pass |
| AC-8.6 | On iOS Safari, Android Chrome and the main desktop browsers, all of these work w | manual | w3-site, w5-verify | todo |
| AC-8.7 | Opening a photo from the wall changes the URL to /photo/<id>; previous, next and | auto | w3-site, w4.2-site, w4.5-photo-progressive, w4.95-photo-page | auto-pass |
| AC-8.8 | Pasting a single photo link into a new tab or another device shows that photo, i | auto | w3-site, w4.3-exif-table, w4.5-photo-progressive, w4.95-photo-page | auto-pass |
| AC-8.9 | Reloading a single photo page shows the page normally, with no GitHub Pages 404. | auto | w3-site | auto-pass |
| AC-8.10 | A link with an unknown id or to a hidden photo shows a friendly not-found page w | auto | w3-site, w4.9-not-found | auto-pass |
| AC-8.11 | The copy link button copies a complete working URL (including the site's base pa | auto | w3-site, w4.95-photo-page | auto-pass |
| AC-8.12 | Pasting a photo link into common messaging apps shows a preview with the photo's | manual | w5-verify | todo |
| AC-8.13 | Header, filter row and photo area are stacked top to bottom, with no other title | auto | w3-site, w4.94-home-filters | auto-pass |
| AC-8.14 | From 640 px up the filter row (data-testid="filter-row", owner decision of 2026- | auto | w3-site, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.9-not-found, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.15 | Selecting one tag shows only photos with that tag, and (once the needed years ar | auto | w3-site, w4.94-home-filters | auto-pass |
| AC-8.16 | Clicking "All tags" clears every tag filter. | auto | w3-site, w4.94-home-filters | auto-pass |
| AC-8.17 | After changing the sort, photo i of the first 8 goes into the column with the sm | auto | w3-site | auto-pass |
| AC-8.18 | Photos in the masonry keep their original aspect ratio, with no cropping or dist | auto | w3-site, w3.1-ui | auto-pass |
| AC-8.19 | Phone (about 375 px wide), tablet and desktop widths show 1, 3 and 4 columns (ow | auto | w3-site, w3.1-ui, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.96-phone | auto-pass |
| AC-8.20 | Tag and sort state are written to the URL; opening that URL or reloading shows t | auto | w3-site, w4.2-site | auto-pass |
| AC-8.21 | When nothing matches, an empty state with a clear filters button is shown; click | auto | w3-site, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.94-home-filters | auto-pass |
| AC-8.22 | The tag chips and sort menu work with Tab, Enter or Space and the arrow keys; a  | auto | w3-site, w4.1-ui, w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.94-home-filters | auto-pass |
| AC-8.23 | Rendering the thumbnail wall, the single photo page and the download slot produc | auto | w4-sync | auto-pass |
| AC-8.24 | Downloadable photos show the button with format and file size (format: original. | auto | w4-sync, w4.95-photo-page | auto-pass |
| AC-8.25 | The downloaded file has the same MD5 as the original and the original file name, | real-aws | w4-sync, w5-verify | todo |
| AC-8.26 | For a photo that is not downloadable, its downloads/ path gets 403 or 404; the o | real-aws | w4-sync, w5-verify | manual-pass |
| AC-8.27 | After an upload and a sync, downloads/ has one file per public photo (every new  | real-aws | w4-sync, w5-verify | manual-pass |
| AC-8.28 | A photo with hidden: true given directly to the download slot renders no button, | auto | w4-sync | auto-pass |
| AC-8.29 | Making a photo with GPS (geo present; the public download keeps EXIF GPS, so geo | auto | w3-admin-ui, w4.2-admin | auto-pass |
| AC-8.30 | The single photo page shows a location map (Leaflet plus OpenStreetMap) with exa | auto | w4-deploy-giscus-map, w4.2-site | auto-pass |
| AC-8.31 | With the "recently added" sort, photos are ordered by uploadedAt, newest first,  | auto | w3-site, w4.2-site, w4.91-undated-file | auto-pass |
| AC-8.32 | The gallery wall has no "Filter" button and no side panel: rendered at 375 px an | auto | w3-site, w4.2-site, w4.6-year-row, w4.7-site-no-panel | auto-pass |
| AC-8.33 | When setting a batch downloadable and some selected photos have GPS, the admin t | auto | w3-admin-ui, w4.2-admin | auto-pass |
| AC-8.34 | After changing a photo's date taken so that its year changes, the old single pho | auto | w3-site, w4.91-undated-file | auto-pass |
| AC-8.35 | The shooting summary (shootingSummary from @gallery/ui, shown in the admin's rea | auto | w3.1-ui, w4.3-exif-table | auto-pass |
| AC-8.36 | With 5000 synthetic photos at a 1280×800 desktop viewport, the thumbnail request | auto | w3.1-ui, w4.96-phone | auto-pass |
| AC-8.37 | A photo whose thumbnail has not loaded yet already has its final size and positi | auto | w3.1-ui, w4.96-phone | auto-pass |
| AC-8.38 | With the placeholder setting on, the image URL of a resized image is https://pla | auto | w3.1-ui, w4.3-exif-table, w4.5-photo-progressive | auto-pass |
| AC-8.39 | The site header shows the app name from app.name (「cycheng-at-work 工作相片記錄」 in zh | auto | w4.2-site, w4.9-not-found | auto-pass |
| AC-8.40 | The site header renders no <nav> element; since the owner request of 2026-12-25  | auto | w4.2-site, w4.96-phone, w4.98-stats | auto-pass |
| AC-8.41 | The single photo page's return button has the ui package's left arrow icon (not  | auto | w4.2-site, w4.95-photo-page, w4.96-phone | auto-pass |
| AC-8.42 | The default sort is date taken, newest first (owner decision of 2026-12-25; "rec | auto | w4.2-site, w4.94-home-filters, w4.95-photo-page | auto-pass |
| AC-8.43 | In the dark theme the map container carries the dark map style (the tile pane ha | auto | w4.2-site | auto-pass |
| AC-8.44 | The site shows no common tags section, and the bundled site config (virtual:site | auto | w4.2-site, w4.7-site-no-panel | auto-pass |
| AC-8.45 | A photo added by npm run upload gets downloadable: true, whether or not it has G | auto | w4.1-cli | auto-pass |
| AC-8.46 | Below the tags and above the license, under the EXIF summary, the opened button  | auto | w4.3-exif-table, w4.95-photo-page, w5-verify | auto-pass |
| AC-8.47 | Table values: camera and lens as stored, trimmed. Focal length, aperture, shutte | auto | w4.3-exif-table, w4.95-photo-page, w5-verify | auto-pass |
| AC-8.48 | At 375 px and desktop widths, in zh-TW and en, the single photo page with the op | auto | w4.3-exif-table, w4.5-photo-progressive, w4.95-photo-page, w5-verify | auto-pass |
| AC-8.49 | A photo whose title is empty or only whitespace is labelled with its id, never w | auto | w4.4-untitled-id, w4.95-photo-page | auto-pass |
| AC-8.50 | On the single photo page the photo box holds the small image (imageUrl("thumb",  | auto | w4.5-photo-progressive, w4.95-photo-page, w5-verify | auto-pass |
| AC-8.51 | The photo box (data-testid="photo-box") has a size set by the large image's widt | auto | w4.5-photo-progressive, w4.95-photo-page, w5-verify | todo |
| AC-8.52 | From 640 px up the filter row starts with a toolbar named gallery.years.label (「 | auto | w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.9-not-found, w4.91-undated-file, w4.94-home-filters | auto-pass |
| AC-8.53 | With year=<YYYY> the wall shows exactly the public photos with that year whose d | auto | w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.91-undated-file, w4.94-home-filters, w4.95-photo-page | auto-pass |
| AC-8.54 | At 640 px and 1280 px, in zh-TW and en, with an index of at least 10 years: the  | auto | w4.6-year-row, w4.7-site-no-panel, w4.8-photo-calendar, w4.94-home-filters | auto-pass |
| AC-8.55 | The filter row's last element, after the sort menu, is a button named gallery.ca | auto | w4.8-photo-calendar, w4.94-home-filters | auto-pass |
| AC-8.56 | For a fixture year whose 1 January is not a Sunday, the open grid has one column | auto | w4.8-photo-calendar, w4.91-undated-file, w4.94-home-filters | auto-pass |
| AC-8.57 | With the calendar open, the shown year is the date year when set, else year=<YYY | auto | w4.8-photo-calendar, w4.91-undated-file, w4.94-home-filters | auto-pass |
| AC-8.58 | Choosing a day with count n > 0 writes date=<YYYY-MM-DD> and year=<YYYY> to the  | auto | w4.8-photo-calendar, w4.94-home-filters, w4.95-photo-page | auto-pass |
| AC-8.59 | At 768 px (375 px before the owner request of 2026-12-25 that phones get no cale | auto | w4.8-photo-calendar, w4.94-home-filters | auto-pass |
| AC-8.60 | On the not-found page (the page variant at an unknown path and the photo variant | auto | w4.9-not-found, w4.94-home-filters | auto-pass |
| AC-8.61 | Below the description, when the carried filters hold any tag, a year, a date or  | auto | w4.9-not-found, w4.94-home-filters | auto-pass |
| AC-8.62 | The not-found page shows a pixel camera with a cracked lens: a container data-te | auto | w4.9-not-found | auto-pass |
| AC-8.63 | At 375 px and at desktop width (1280 px), in zh-TW and en, in the light, dark an | auto | w4.9-not-found, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.64 | Undated photos (W4.91; dateSource file, no year, in photos-unknown.json): with s | auto | w4.91-undated-file, w4.95-photo-page | auto-pass |
| AC-8.65 | The wall holds, before the photo area, one role="status" text with gallery.resul | auto | w4.8-photo-calendar, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.66 | On the single photo page every tag chip of the tags section (photo.tags) has ari | auto | w4.2-site, w4.94-home-filters, w4.95-photo-page | auto-pass |
| AC-8.68 | Default filters (owner decision of 2026-12-26; a default year from 2026-12-25 un | auto | w4.6-year-row, w4.94-home-filters, w4.95-photo-page | auto-pass |
| AC-8.69 | One-line fit of the tag chips (owner decision of 2026-12-26, W4.94). For given w | auto | w4.2-site, w4.94-home-filters | auto-pass |
| AC-8.70 | Sticky top (owner request, 2026-12-25): at 375 px and 1280 px, in zh-TW and en,  | auto | w4.6-year-row, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.71 | Home page metadata (owner decision of 2026-12-25): transforming an index.html wh | auto | w4-deploy-giscus-map | auto-pass |
| AC-8.72 | Load more (owner request, 2026-12-25), in zh-TW and en. Page size (owner decisio | auto | w3-site, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.73 | No calendar on phones (owner request of 2026-12-25): at 375 px, in zh-TW and en, | auto | w4.8-photo-calendar, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.74 | Phone tag row (owner decision of 2026-12-26, W4.96; one tag menu before). Below  | auto | w4.2-site, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.75 | Phone year menu (owner request of 2026-12-25). Below 640 px wide the toolbar nam | auto | w4.6-year-row, w4.94-home-filters, w4.96-phone | auto-pass |
| AC-8.76 | Load order (owner request of 2026-12-26, Lighthouse audit; targets in docs/perfo | auto | w4-deploy-giscus-map, w4.94-home-filters, w4.95-photo-page, w4.96-phone, w4.97-view-count, w4.98-stats | auto-pass |
| AC-8.77 | Image size on phones (owner decision of 2026-12-26). Below 640 px wide the singl | auto | w4-deploy-giscus-map, w4.95-photo-page | auto-pass |
| AC-8.78 | Tags of the shown year (owner decision of 2026-12-26, W4.94; on phones too since | auto | w4.94-home-filters, w4.96-phone | todo |
| AC-8.79 | Tags outside the shown year (owner decision of 2026-12-26, W4.94). The menu gall | auto | w4.94-home-filters, w4.96-phone | todo |
| AC-8.80 | EXIF summary and folded table (owner decision of 2026-12-26, W4.95), in zh-TW an | auto | w4.95-photo-page | todo |
| AC-8.81 | Position (owner decision of 2026-12-26, W4.95), in zh-TW and en. The toolbar's d | auto | w4.95-photo-page | todo |
| AC-8.82 | Photo page layout (owner decision of 2026-12-26, W4.95), at 375, 768 and 1280 px | auto | w4.95-photo-page, w4.96-phone, w4.97-view-count | todo |
| AC-8.83 | Same-day strip (owner decision of 2026-12-26, W4.95), in zh-TW and en. When at l | auto | w4.95-photo-page | todo |
| AC-8.84 | Phone header (owner decision of 2026-12-26, W4.96), in zh-TW and en. Below 640 p | auto | w4.96-phone | todo |
| AC-8.85 | Captions under the photos (owner decision of 2026-12-26, W4.96), in zh-TW and en | auto | w4.96-phone | todo |
| AC-8.86 | Phone photo page header (owner decision of 2026-12-26, W4.96). Below 640 px, on  | auto | w4.96-phone | todo |
| AC-9.1 | After a push the site updates automatically, within 10 minutes. | manual | w4-deploy-giscus-map, w5-verify | manual-pass |
| AC-9.2 | When the build or data validation fails, the live version is not overwritten. | manual | w4-deploy-giscus-map, w5-verify | manual-pass |
| AC-9.3 | CI runs on pull_request and on pushes to main, and its steps include the type ch | auto | w0-bootstrap | auto-pass |
| AC-10.1 | After the upload, the number of photos in the gallery equals the number of suppo | real-aws | w5-verify | manual-pass |
| AC-10.2 | The upload can run in batches; after an interruption a rerun finishes the rest,  | real-aws | w5-verify | manual-pass |
| AC-10.3 | After the upload, the 「未歸檔」 / "Unfiled" filter (W4.92; formerly "no tags") in th | real-aws | w5-verify | manual-pass |
| AC-11.1 | Opening a photo loads Giscus in the comment area; after signing in with GitHub,  | manual | w5-verify | todo |
| AC-11.2 | Giscus is configured with data-mapping="specific" and data-term=<photo id>; the  | auto | w4-deploy-giscus-map | auto-pass |
| AC-11.3 | The site never calls the GitHub API; the only Giscus configuration is specific m | auto | w4-deploy-giscus-map | auto-pass |
| AC-11.4 | The embed has reactions enabled (data-reactions-enabled="1"), the comment slot s | auto | w4-deploy-giscus-map | auto-pass |
| AC-11.5 | Hidden photos and the not-found page do not load the Giscus script. | auto | w4-deploy-giscus-map, w4.9-not-found | auto-pass |
| AC-11.6 | The Giscus script element has data-lang="zh-TW"; switching the site theme sends  | auto | w4-deploy-giscus-map | auto-pass |
| AC-11.7 | Rendering the thumbnail wall adds no script[src*=giscus]; the Giscus script is a | auto | w4-deploy-giscus-map, w4.9-not-found | auto-pass |
| AC-11.8 | After deleting a comment or locking a discussion on GitHub and reloading the pho | manual | w5-verify | todo |
| AC-12.1 | Buttons, inputs, tag chips and other base components in admin and site come from | auto | w3-site, w3.1-ui, w4.1-ui, w4.3-exif-table, w4.5-photo-progressive | auto-pass |
| AC-12.2 | Changing one design token (for example the primary color) changes both apps: bot | auto | w3-site, w4.1-ui, w4.2-site, w4.3-exif-table, w4.5-photo-progressive, w4.8-photo-calendar, w4.9-not-found | auto-pass |
| AC-12.3 | The light, dark and EVA themes are readable, with text contrast meeting WCAG AA. | auto | w2-ui-locales, w4.8-photo-calendar | auto-pass |
| AC-12.4 | At phone (about 375 px wide), tablet and desktop widths, the thumbnail wall and  | auto | w3-admin-ui, w3-site, w3.1-ui, w4.93-admin-redesign | auto-pass |
| AC-12.5 | With the keyboard alone one can open a photo, go to the previous and next photo, | auto | w3-admin-ui, w3-site, w3.1-ui, w4.93-admin-redesign, w4.95-photo-page | auto-pass |
| AC-12.6 | The site's production CSS is at most 50 KB gzipped: after vite build of packages | auto | w3-site | auto-pass |
| AC-12.7 | In both site and admin the header has a theme menu with system, light, dark and  | auto | w3.1-ui, w4.1-ui | auto-pass |
| AC-12.8 | Site and admin render the same header component, language menu and theme menu fr | auto | w3.1-ui, w4.1-ui, w4.2-site, w4.9-not-found, w4.93-admin-redesign, w4.98-stats | auto-pass |
| AC-12.9 | A selected TagChip has no underline class and has the check icon; selected and u | auto | w4.1-ui, w4.2-admin, w4.93-admin-redesign, w4.96-phone | auto-pass |
| AC-12.10 | The i18n setup of @gallery/ui takes the locale key of the document title, defaul | auto | w4.1-ui | auto-pass |
| AC-13.1 | Components in the source contain no hard-coded user-visible strings; a lint rule | auto | w0-bootstrap | auto-pass |
| AC-13.2 | On a first visit, an English browser shows English and anything else shows Tradi | auto | w2-ui-locales | auto-pass |
| AC-13.3 | After switching language, all UI text updates immediately with no reload, and <h | auto | w2-ui-locales | auto-pass |
| AC-13.4 | With plural suffixes (_one, _other) removed, the key sets of both locale files a | auto | w0-bootstrap | auto-pass |
| AC-13.5 | When an English translation is deliberately removed, the screen shows the Tradit | auto | w2-ui-locales | auto-pass |
| AC-13.6 | Dates and numbers follow the language (for example Traditional Chinese 2025/11/1 | auto | w2-ui-locales | auto-pass |
| AC-13.7 | Strings with counts handle English singular and plural correctly (1 photo, 2 pho | auto | w2-ui-locales | auto-pass |
| AC-13.8 | After switching the site language to English, the Giscus script element still ha | auto | w4-deploy-giscus-map | auto-pass |
| AC-13.9 | In English at phone width (about 375 px), the tag bar, sort menu and buttons do  | auto | w3-site, w4.2-site, w4.3-exif-table, w4.5-photo-progressive, w4.94-home-filters, w4.95-photo-page, w4.96-phone | auto-pass |
| AC-13.10 | Titles, descriptions and tags typed by the owner are shown as is in both languag | auto | w3-site | auto-pass |
| AC-13.11 | The main admin flows work fully in both languages: in zh-TW and in en, filter -> | auto | w3-admin-ui, w4.2-admin, w4.93-admin-redesign | auto-pass |
| AC-13.12 | Text on screen can be changed by editing only the JSON files in locales, without | auto | w2-ui-locales | auto-pass |
| AC-13.13 | Any change that adds or changes UI and adds user-visible strings must include th | auto | w0-bootstrap | auto-pass |
| AC-14.1 | A newly uploaded photo's license is defaultLicense (default by-nc-sa); after cha | auto | w2-cli | auto-pass |
| AC-14.2 | After the first full upload, every photo has a license field; a missing field or | auto | w1-shared | auto-pass |
| AC-14.3 | After changing one photo to by in the admin tool and saving, that photo shows CC | auto | w2-admin-core | auto-pass |
| AC-14.4 | After batch-selecting 30 photos, setting them to cc0 and saving, the photo array | auto | w2-admin-core | auto-pass |
| AC-14.5 | The single photo page shows the license short name, full name and author; the li | auto | w3-site | auto-pass |
| AC-14.6 | The license link has rel="license"; license and creator in the JSON-LD match wha | auto | w3-site | auto-pass |
| AC-14.7 | An arr photo shows only "All rights reserved", with no link. | auto | w3-site | auto-pass |
| AC-14.8 | License name strings show correctly in Chinese and English, and short names are  | auto | w3-site | auto-pass |
| AC-14.9 | Without creatorName, the license area skips the author line, never showing a bla | auto | w3-admin-ui, w3-site | auto-pass |
| AC-14.10 | The site has no license filter (removed in W4.7 with the "Filter" panel, AC-8.32 | auto | w3-site, w4.7-site-no-panel | auto-pass |
| AC-15.1 | After batch-changing the tags of 30 photos in the admin tool, saving and running | auto | w4-sync | auto-pass |
| AC-15.2 | After making 30 photos downloadable, saving and running sync, only those 30 are  | auto | w4-sync | auto-pass |
| AC-15.3 | After turning 5 of them back to not downloadable and syncing, only those 5 downl | auto | w4-sync | auto-pass |
| AC-15.4 | When the S3 client fails on the Nth command and sync is run again against the sa | auto | w4-sync | auto-pass |
| AC-15.5 | The list printed by --dry-run matches the real run's result, and no file is chan | auto | w4-sync | auto-pass |
| AC-15.6 | Without a snapshot, sync falls back to a full comparison: it lists downloads/ an | auto | w4-sync | auto-pass |
| AC-15.7 | After a successful sync, data/.sync-state.json is the post-sync state snapshot;  | auto | w4-sync | auto-pass |
| AC-15.8 | After the JSON is reordered or its formatting changes (same content), sync print | auto | w4-sync | auto-pass |
| AC-15.9 | After making a photo downloadable and syncing, then turning it back and syncing  | auto | w4-sync | auto-pass |
| AC-15.10 | After unhiding a hidden, downloadable photo and syncing, its download copy is re | auto | w4-sync | auto-pass |
| AC-15.11 | After deleting 3 photos (ignored), saving and running sync, it lists the origina | auto | w4-sync | auto-pass |
| AC-15.12 | After an interruption during deletion (the S3 client fails on the Nth delete), a | auto | w4-sync | auto-pass |
| AC-16.1 | POST /<id> of a photo with a record adds exactly one and answers the new count;  | auto | w4.97-counter-service | todo |
| AC-16.2 | Automatic setup: POST of an id without a record requests the configured index.js | auto | w4.97-counter-service | todo |
| AC-16.3 | The service answers 403 to a request whose Origin is missing or is not the confi | auto | w4.97-counter-service | todo |
| AC-16.4 | GET /<id> answers the current count, 0 for an id without a record, and changes n | auto | w4.97-counter-service | todo |
| AC-16.5 | The database schema has one table with exactly two columns, the photo id and the | auto | w4.97-counter-service | todo |
| AC-16.6 | On a photo page shown for one second in a visible tab, a browser without the mar | auto | w4.97-view-count | todo |
| AC-16.7 | The count shows under the photo's h1 as photo.views with the number through form | auto | w4.97-view-count | todo |
| AC-16.8 | At 375, 768 and 1280 px, in zh-TW and en, the count stands on one line between t | auto | w4.97-view-count | todo |
| AC-16.9 | On the deployed site a photo opened for the first time shows its count, a reload | manual | w5-verify | todo |
| AC-16.10 | The wall and the not-found page (an unknown id or a hidden photo) send no reques | auto | w4.97-view-count | todo |
| AC-17.1 | The export takes the counts and the day before the current day in Asia/Taipei: c | auto | w4.98-stats | todo |
| AC-17.2 | An export whose day is already covered by counts.json changes no file. A count t | auto | w4.98-stats | todo |
| AC-17.3 | When the Cloudflare API does not answer 200, reports an error or answers somethi | auto | w4.98-stats | todo |
| AC-17.4 | The workflow stats.yml runs on a schedule at 00:17 Asia/Taipei and by hand, does | auto | w4.98-stats | todo |
| AC-17.5 | The site build writes data/stats.json as described above from a valid export: wi | auto | w4.98-stats | todo |
| AC-17.6 | /stats shows the heading stats.title, the last day covered, and the photos of th | auto | w4.98-stats | todo |
| AC-17.7 | The trend is a line chart of daily with a zero baseline and round axis values. P | auto | w4.98-stats | todo |
| AC-17.8 | Without stats.json (404) the page says stats.notReady; after another failure or  | auto | w4.98-stats | todo |
| AC-17.9 | The header has the link site.stats to /stats on the wall, the photo page and the | auto | w4.98-stats | todo |
| AC-17.10 | At 375, 768 and 1280 px, in zh-TW and en, the statistics page has no horizontal  | auto | w4.98-stats | todo |
| AC-17.11 | The page's code is in a chunk of its own, not in the main script, and the wall a | auto | w4.98-stats | todo |
| AC-17.12 | On GitHub, after the owner has set the token and the account id, a run by hand c | manual | w5-verify | todo |
