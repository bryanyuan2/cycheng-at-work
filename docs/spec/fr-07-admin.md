# FR-7 Offline admin tool (P0)

> Priority: P0 · Milestone: M2 · Depends on: FR-5, FR-14 · Main directories: admin (API and UI), shared

**Requirements**

- `npm run admin` starts the local API (bound to 127.0.0.1 only) and the React UI together and opens the browser.
- The local API must guard against requests that other pages in the browser send to localhost: each start generates a random token, every request must carry it, and the Host and Origin headers are checked; anything that does not match is refused. Only the tool's own page can obtain the token.
- The thumbnail wall uses virtual scrolling. Thumbnails are read from the local `.cache/thumbs/` first, and from the CDN only when not cached, so the tool works offline.
- Selection: click, Ctrl/Cmd to add, Shift for a range, drag to box-select, select all current filter results.
- Filters: tags, year, no tags, hidden. Tags sit in a tag bar like the site's (FR-8.1): tag chips with counts, a "More" menu for the rest, several tags select photos that have all of them; year, no tags and hidden are in a "Filter" side panel opened from the right of the tag bar, as on the site.
- Single edit: title, description, date taken (source recorded as manual; a changed photo moves to its new year's file), tags (with autocomplete), public or hidden, original download on or off, license, place correction. EXIF is read-only and shows the same EXIF summary and shooting summary lines as the site's photo page (FR-8), plus file name, size and GPS.
- Batch edit: add tags, remove tags, replace tags, hide or show, set original download, set license, correct place. The batch panel lists every tag in the selected photos with counts (for example 12/30).
- Tag management: global rename, merge, delete, alias table.
- Editing experience: Undo and Redo, unsaved changes warning, diff preview before saving, keyboard shortcuts (T for tags, left and right to switch, Ctrl+S, Ctrl+Z).
- Look and layout follow the public site (FR-12): the same header (app name on the left; language menu and theme menu on the right), the same tag chips, thumbnail cards, side panel and spacing. Editing actions (Undo, Redo, tag management, save) sit in a toolbar row under the header.
- Deleting a photo marks it ignored in the ledger. The admin tool never touches S3; S3 files are deleted only by the sync command, after the owner confirms (FR-15).
- Editable and read-only fields are kept apart, so re-extracting EXIF never overwrites manual edits.

**Acceptance criteria**

- AC-7.1: The service binds only to 127.0.0.1; other machines on the same network cannot connect.
- AC-7.2: With 5000 photos loaded, the DOM holds at most 200 elements matching `[data-testid="thumb"]` at the top, after scrolling to the middle and after scrolling to the end; continuous scrolling in desktop Chrome stays at 50 fps or more (measured with DevTools Performance; manual, in w5-verify).
- AC-7.3: After selecting 30 photos, adding a tag in a batch and saving, those 30 records have the tag; parsed before and after save, the photo arrays of the `photos-YYYY.json` files differ in exactly those 30 ids, the bytes of every other record are unchanged, and `index.json` changes only in derived counts.
- AC-7.4: The batch panel shows tag counts correctly, and clicking a tag adds it to or removes it from the whole batch.
- AC-7.5: Every batch operation can be undone and redone; after undo, the data is exactly as before the operation.
- AC-7.6: After renaming or merging a tag, every photo is updated and no old tag remains.
- AC-7.7: Saving is atomic (write a temp file, then rename); before saving, a backup goes to `data/.backup/`, keeping the latest N copies; killing the program while saving never leaves a corrupt JSON file.
- AC-7.8: With the network disconnected, the tool starts and editing and saving work.
- AC-7.9: After deleting a photo in the tool, the ledger status of its MD5 is ignored and it no longer appears in the gallery JSON.
- AC-7.10: The diff preview before saving lists every changed field and matches the git diff of what is actually written; Ctrl+S saves, Ctrl+Z undoes, T adds a tag, and left and right switch photos.
- AC-7.11: Entering an alias tag (for example trip from the alias list) and saving writes the canonical tag; rename, merge, delete and alias mapping in tag management are each verified at least once.
- AC-7.12: A request to the local API from another page in the browser (not the tool's own page) is refused for lacking the token or for a mismatched Origin.
- AC-7.13: The admin read-only EXIF section shows the EXIF summary (AC-8.4) and the shooting summary (AC-8.35) produced by the same shared functions the site uses, with no formatting code of its own (static check: admin imports them from `@gallery/ui`).
- AC-7.14: The admin tag filter is a tag bar of `TagChip`s with counts and a "More" dropdown; selecting two tags shows exactly the photos that have both; year, no tags and hidden are set in a `SidePanel` opened by a "Filter" button, and the selection is cleared when the filters change (as today).
