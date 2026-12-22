# Definition of Done

A piece of work is done only when all three levels below are met: single feature, milestone, and overall launch.

**A. Single feature (each sub-ticket)**

- Every acceptance criterion (AC) passes, and each AC has a reproducible verification record (command output or screenshot).
- The code passes the TypeScript type check and lint with no errors.
- Core logic has unit tests: MD5 deduplication, date taken and year parsing, GPS precision reduction, batch tag operations, Undo and Redo, atomic JSON writes.
- When a data format changes, the zod schemas in shared are updated in the same change and a migration script for existing data is provided.
- No new sensitive information: no AWS keys, absolute local paths or precise home coordinates in the repo.
- The matching README section is updated.
- When UI is added or changed, every user-visible string is in `locales/zh-TW.json` and `locales/en.json`, the keys match, and the English layout has been checked not to break.

**B. Milestones**

- M1: upload completed with test photo fixtures and mock S3; a rerun adds 0 photos; the interrupt-and-rerun drill has been done; every supported format has at least one passing test file. The real 50-photo test batch moved to M5.
- M2: after a batch edit of 30 photos, git diff contains only those 30 records; Undo and Redo have been exercised; editing and saving work offline.
- M3: with 5000 photos, scrolling and filtering are smooth; tested on iOS Safari, Android Chrome and desktop browsers.
- M3 (completed in W3.1): the site and the admin tool share one header, based on the site's, with the same language and theme menus, and the theme choice (system, light, dark) is remembered in both; the photo page and the admin's read-only EXIF section show the shooting summary; the gallery requests only thumbnails near the visible area; `npm run demo` shows the site with placeholder images.
- M4: automatic deployment after a push succeeds; a deliberately broken build leaves the live version untouched; after setting 30 photos downloadable in one batch, sync processes only those 30 from the state snapshot and reprocesses no other photo.
- M5: the real 50-photo test batch succeeds; the real-environment and manual verification checklist all pass; the full upload summary has been checked; a drill of restoring originals from the local backup to S3 and comparing MD5s has been done.

**C. Overall launch (the condition for cancelling Flickr)**

- Every P0 acceptance criterion passes; P1 items are done or explicitly scheduled for a later version.
- The 50-photo test batch and the full upload (about 2000 photos) have each been run once, with recorded results.
- Local originals have a separate backup; 50 photos sampled on the new site have dates taken, places and shooting summaries (focal length, aperture, shutter speed, ISO, exposure compensation) that match the originals' EXIF.
- Originals are kept in at least two copies (S3 and the owner's local backup).
- AWS Budgets alerts are enabled and their notification tested; no credentials in the repo or its history.
- The README describes the daily workflow, environment setup and restore steps.
- Every open question (`open-questions.md`) is resolved, and the English locale file has been reviewed.
