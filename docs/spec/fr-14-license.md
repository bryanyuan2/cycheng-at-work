# FR-14 Photo licenses (Creative Commons) (P0)

> Priority: P0 · Milestone: M1 (data), M2 (editing), M3 (display) · Depends on: FR-5 · Main directories: shared, cli, admin, site

Every photo carries a Creative Commons license. The system default is CC BY-NC-SA 4.0 (Attribution-NonCommercial-ShareAlike 4.0 International), and each photo can be changed individually. The license field affects the data format and is expensive to add later, so it is P0.

**Requirements**

- Each photo has a `license` field with one of: `by`, `by-sa`, `by-nc`, `by-nc-sa` (default), `by-nd`, `by-nc-nd`, `cc0`, `arr` (all rights reserved).
- The default license is `defaultLicense` in `data/config.json`, default `by-nc-sa` (confirmed by the owner before W5). A newly uploaded photo gets the default at that time in its `license` field; a later change to `defaultLicense` affects only new uploads, never existing photos.
- All of the roughly 2000 photos in the first full upload get the default license automatically, with no per-photo setup.
- The offline admin tool sets the license per photo or in batches (including "select all current filter results"); batch changes can be undone. The admin tool has no license filter, and since W4.7 (owner request, 2026-12-24) neither has the site; the license stays shown on each photo page.
- The info panel of the single photo page shows the license: short name (for example CC BY-NC-SA 4.0), full name, and a link to the official Creative Commons license deed, in the site's language (`deed.zh-hant` for Traditional Chinese, `deed.en` for English). `cc0` links to the public domain dedication page; `arr` shows text only, with no link.
- Attribution needs author info: `creatorName` and the optional `creatorUrl` in `data/config.json`. The owner's values: `creatorName` `bryanyuan2`, `creatorUrl` `https://bryanyuan2.github.io`. The license area shows the author name, clickable when a link is set.
- Pages carry machine-readable markup: license links have `rel="license"`, and the single photo page's structured data (JSON-LD ImageObject) includes `license`, `creator` and `creditText`.
- Thumbnails on the wall show no license. The download original button shows the license short name next to it; download copies keep the original's EXIF, with copyright fields unchanged.
- License names and labels go to the locale files per FR-13; license short names (for example CC BY-NC-SA 4.0) are not translated.
- The owner must confirm that the photos' copyright is their own and that they contain no others' work or content needing separate consent; the system makes no judgment.

**Acceptance criteria**

- AC-14.1: A newly uploaded photo's `license` is `defaultLicense` (default `by-nc-sa`); after changing `defaultLicense` and uploading again, new photos use the new value and existing photos are unchanged.
- AC-14.2: After the first full upload, every photo has a `license` field; a missing field or a value outside the enumeration is refused by JSON validation.
- AC-14.3: After changing one photo to `by` in the admin tool and saving, that photo shows CC BY 4.0 and other photos are unchanged.
- AC-14.4: After batch-selecting 30 photos, setting them to `cc0` and saving, the photo arrays of the `photos-YYYY.json` files, parsed before and after save, differ in exactly those 30 ids, the bytes of every other record are unchanged, `index.json` changes only in derived counts, and the change can be undone.
- AC-14.5: The single photo page shows the license short name, full name and author; the link goes to the right Creative Commons deed, in the site's language.
- AC-14.6: The license link has `rel="license"`; `license` and `creator` in the JSON-LD match what the page shows.
- AC-14.7: An `arr` photo shows only "All rights reserved", with no link.
- AC-14.8: License name strings show correctly in Chinese and English, and short names are not translated.
- AC-14.9: Without `creatorName`, the license area skips the author line, never showing a blank or undefined; the admin tool reminds the owner to set an author name.
- AC-14.10: The site has no license filter (removed in W4.7 with the "Filter" panel, AC-8.32): a URL with `license=CC-BY-4.0` (or any other license value) shows exactly the same photo ids as the same URL without it, and the next tag, year or sort change drops the parameter from the URL (unit test).
