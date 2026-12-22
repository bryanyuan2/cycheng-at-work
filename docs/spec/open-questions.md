# Open questions

Answered questions have been written back into their sections and removed from this table; numbers keep their original values. The questions below are still open; until answered, the "current default" applies. The review of the English locale file is scheduled during development and listed in the Definition of Done. The "current default" is what the spec assumes for now.

| # | Question | Options and current default | Affects | Owner decision |
| --- | --- | --- | --- | --- |
| 9 | Whether share links show a thumbnail preview | Currently P1 (a static page per photo generated at build time); could become P0 or be dropped | FR-8 |  |
| 14 | Default for original downloads | Off by default (current default; enabled per photo or per batch) or all on | FR-8.2 |  |

These items keep their defaults and will be written into their sections once confirmed: the initial featuredTags and alias lists come from the owner later (FR-8.1); CloudFront uses no custom domain by default (FR-6).

Decided before W5 (2026-12-22) and written into their sections: Q19 Budgets threshold USD 5 a month (FR-6); Q20 `creatorName` `bryanyuan2`, `creatorUrl` `https://bryanyuan2.github.io` (FR-14); default license `by-nc-sa` confirmed (FR-14); originals use Glacier Instant Retrieval (FR-6).
