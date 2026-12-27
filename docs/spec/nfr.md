# Non-functional requirements

| Category | Requirement |
| --- | --- |
| Cost | Target: a yearly total cost clearly below the Flickr fee. With 25 to 40 GB of originals, S3 storage is about 1 USD a month (check current AWS prices). A cost alert is required, at USD 5 a month (owner decision). |
| Performance | 5000 records of JSON at most 1 MB compressed; the thumbnail wall loads lazily; filtering under 200 ms (measured as in AC-8.2). The library has about 2000 photos; performance ACs keep 5000 as a safety margin. Page load meets the Lighthouse budgets of `docs/performance.md` (owner request of 2026-12-26). |
| Reliability | Every file write is atomic; automatic backups; uploads can be interrupted and resumed; git keeps all JSON and the ledger. |
| Backup | Originals are kept in two copies: S3, and a local backup the owner maintains separately from the upload source folder. Comment and like data (GitHub Discussions) is exported regularly through the GitHub API, and the view counts (FR-16) are exported from the DynamoDB table. There is no third cloud copy of the originals. |
| Security and privacy | The originals bucket blocks public access; credentials never enter the repo; the admin tool binds to localhost only; resized images have EXIF removed; GPS in JSON is reduced to 3 decimal places (except downloadable copies of originals, see FR-8.2). The public repo contains the JSON under data/ and ledger.jsonl (with original file names and S3 paths). .cache/, data/.backup/, .env and any credential file must be in .gitignore; credentials come only from environment variables or an AWS profile. |
| Compatibility | Node.js LTS; browsers: the latest two major versions of Chrome, Safari, Firefox and Edge. |
| Maintainability | TypeScript throughout; the three apps share the shared package; the ledger has a version field; schema changes come with a data migration script. |
