# FR-8.2 Original download (P1)

> Priority: P1 · Milestone: M4 · Depends on: FR-6 · Main directories: site, cli, admin (download switch and GPS warning)

Originals can only be downloaded, never previewed on the site.

**Requirements**

- No page of the site loads or shows an original: the thumbnail wall and single photo page use only the medium and large display images, and an original is reachable only through the "Download original" button.
- For a downloadable photo, the single photo page shows a "Download original" button with format and file size (for example JPG, 7.2 MB).
- Clicking it downloads the original file (response header `Content-Disposition: attachment`) with the file name from the photo record's original.name (non-ASCII names encoded per RFC 5987) and the same bytes as the original. Content-Disposition comes from a CloudFront response headers policy or from S3 object metadata written when copying.
- Whether a photo is downloadable is set by its `downloadable` field, off by default. The owner sets it in the offline admin tool per photo or in batches, including "select all current filter results".
- The original itself stays in the private `originals/`. For downloadable photos, the sync command `npm run sync-downloads` copies them to the public `downloads/` according to `downloadable`, served through CloudFront; when download is turned off, the same command removes the public copy (after the owner confirms the deletion). Sync is a separate step, so offline editing and saving need no network. The scope of a sync is decided by the state snapshot: only photos that differ from the snapshot are processed (sync rules in FR-15).
- Hidden photos cannot be downloaded.
- Public copies keep the original's full EXIF, including GPS. Making a photo with GPS downloadable in the admin tool shows a warning; a batch change shows how many of the photos have GPS and needs the owner's confirmation.
- Download traffic is monitored with AWS Budgets. For RAW plus JPEG pairs, the JPEG or main file is the default download, and the RAW gets a second download button (P2).

**Acceptance criteria**

- AC-8.23: On any page, the browser's network panel shows only thumb, medium and large paths; originals are never requested.
- AC-8.24: Downloadable photos show the button and file size; other photos show no button.
- AC-8.25: The downloaded file has the same MD5 as the original and the original file name, and the browser downloads it directly instead of opening a preview.
- AC-8.26: For a photo that is not downloadable, its `downloads/` path gets 403 or 404; the `originals/` path still gets 403 for anonymous requests.
- AC-8.27: After setting 30 photos downloadable in the admin tool, saving and running the sync command, `downloads/` has those 30 files; after turning download off again and syncing, the files are removed and can no longer be downloaded within 5 minutes.
- AC-8.28: Hidden photos show no download button, and `downloads/` has no copy of them.
- AC-8.29: Making a photo with GPS (`geo` present; the public download keeps EXIF GPS, so `geoOverride` does not count) downloadable shows a privacy warning in the admin tool.
- AC-8.33: When setting a batch downloadable and some selected photos have GPS, the admin tool asks to confirm "N of them have GPS" (a plural locale key, N from `countWithGps()`) and writes only after confirmation.
