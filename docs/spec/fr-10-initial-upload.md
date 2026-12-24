# FR-10 First bulk upload of local photos (P0)

> Priority: P0 · Milestone: M5 · Depends on: FR-1 to FR-7, FR-14 · Main directory: (running and verifying; no new code)

**Requirements**

- The local originals are the only data source: about 2000 photos uploaded in batches with the FR-1 upload command, with no dependence on any Flickr data.
- Tags are organized after upload in the offline admin tool (batch by batch with the 「未歸檔」 / "Unfiled" filter, W4.92).
- Bulk uploads reuse the batching and resume mechanisms of FR-1 and FR-3.
- At the end, print a summary: added, skipped as duplicates, skipped as unsupported, failed.

**Acceptance criteria**

- AC-10.1: After the upload, the number of photos in the gallery equals the number of supported files in the local folder; unsupported files and failures are all listed in the summary.
- AC-10.2: The upload can run in batches; after an interruption a rerun finishes the rest, and running it again creates no duplicate data.
- AC-10.3: After the upload, the 「未歸檔」 / "Unfiled" filter (W4.92; formerly "no tags") in the offline admin tool shows every photo still to be organized.
