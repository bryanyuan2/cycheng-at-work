# FR-6 S3 and CDN (P0)

> Priority: P0 · Milestone: M1 (AC-6.5 and AC-6.7 in M4) · Depends on: FR-5 · Main directory: cli

**Requirements**

- Originals live in a private path and are never public. Storage class: Glacier Instant Retrieval (`GLACIER_IR`, owner decision before W5).
- Resized images are publicly readable, always served through CloudFront (confirmed by the owner). The bucket itself stays private with Block Public Access on. CloudFront reaches the bucket through Origin Access Control, and the bucket policy grants only the thumb/, medium/, large/ and downloads/ prefixes, never originals/.
- Cross-origin (CORS): the site is on GitHub Pages and the images on the CloudFront domain. Loading images with `<img>` needs no CORS, and original downloads are links with `Content-Disposition: attachment`, so v1 sets no CORS. If `fetch`, reading pixels from a canvas or Service Worker caching of CloudFront content is needed later, add CORS in CloudFront's response headers policy, allowing only the owner's site domain (plus localhost during development), and update it when moving to a custom domain. CORS does not prevent hotlinking.
- Resized images get `Cache-Control: public, max-age=31536000, immutable`.
- The downloads/ path uses a shorter cache, `Cache-Control: public, max-age=300`, so a revoked download stops working within 5 minutes; resized images keep the long cache.
- File names come from the MD5. The S3 path (including YYYY/MM) is written to the photo record's original.key on first upload (the ledger's key is a copy) and never changes afterwards. On a rerun after an interruption, the existing original.key or ledger key is reused first. When neither exists, the upload command lists `originals/` once per run (lazily, with ListObjectsV2), builds a map from MD5 to key out of keys ending in `/<md5>.<ext>`, and reuses a hit; only on a miss is the path computed from the local year and month of the date taken. Re-uploading, --force or changing the date taken never produces a new path.
- AWS Budgets cost alerts are enabled, with a monthly threshold of USD 5 (owner decision before W5).
- IAM credentials have least privilege, limited to this bucket, and never enter the repo.

**Acceptance criteria**

- AC-6.1: An anonymous, unsigned request for an original's URL (the `originals/` path) gets 403, also when original downloads are enabled.
- AC-6.2: Resized image URLs can be fetched anonymously, and the response headers carry the immutable cache setting.
- AC-6.3: An AWS Budgets alert exists and one notification test has been done.
- AC-6.4: No AWS key can be found in the repo or its commit history.
- AC-6.8: .gitignore lists .cache/, data/.backup/, .env and credential files; git ls-files shows none of these paths.
- AC-6.9: After reprocessing one photo with --force and moving its date taken to another month, S3 has only one object for that MD5, and the path and the photo record's original.key are unchanged.
- AC-6.5: The `downloads/` path holds only photos whose `downloadable` is true; the `downloads/` path of any other photo gets 403 or 404; after revoking a download and syncing, the path gets 403 or 404 within 5 minutes.
- AC-6.6: Accessing a resized image, a download copy or an original directly through the S3 URL (not through CloudFront) gets 403; Block Public Access stays on at bucket and account level.
- AC-6.7: Browsing the thumbnail wall and a single photo page on the deployed site shows no cross-origin (CORS) errors in the browser console; clicking download original starts a download directly instead of opening a preview.
- AC-6.10: Simulating an interruption after the S3 upload succeeded but before the photo record and ledger were written, a rerun leaves only one S3 object for that MD5; if the two runs parse different months taken, the existing object's path is still reused.
