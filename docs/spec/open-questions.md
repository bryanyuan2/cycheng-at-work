# Open questions

Answered questions have been written back into their sections and removed from this table; numbers keep their original values. The questions below are still open; until answered, the "current default" applies. The review of the English locale file is scheduled during development and listed in the Definition of Done. The "current default" is what the spec assumes for now.

| # | Question | Options and current default | Affects | Owner decision |
| --- | --- | --- | --- | --- |
| 1 | Actual file types | Scan the photo folder first to see which extensions exist and whether there are HEIC, RAW and paired files. Default: support JPEG, PNG, WebP, TIFF, HEIC, RAW | FR-1, FR-2 |  |
| 9 | Whether share links show a thumbnail preview | Currently P1 (a static page per photo generated at build time); could become P0 or be dropped | FR-8 |  |
| 11 | Component library | shadcn/ui (recommended), daisyUI, Headless UI, or plain Tailwind | FR-12 |  |
| 14 | Default for original downloads | Off by default (current default; enabled per photo or per batch) or all on | FR-8.2 |  |
| 19 | AWS Budgets alert threshold | Monthly amount set by the owner | FR-6 |  |
| 20 | Author name and link | Attribution needs an author name (creatorName) and an optional link (creatorUrl), provided by the owner | FR-14 |  |

These items keep their defaults and will be written into their sections once confirmed: the default license is by-nc-sa and must be confirmed before the first upload (FR-14); the initial featuredTags and alias lists come from the owner later (FR-8.1); the S3 storage class is Standard-IA or Glacier Instant Retrieval (FR-6); CloudFront uses no custom domain by default (FR-6). Of these, #11 (component library) must be decided before the W2 ui task starts.
