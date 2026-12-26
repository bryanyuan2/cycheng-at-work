# Spec index

This directory was exported from the Claude Doc spec (2026-12-21 version) and split by section. There is one file per FR; an agent reads only the files it owns plus the data model.

- [00 Overview](00-overview.md): background, goals, users, system overview, technology choices
- [Data model](data-model.md)
- [Non-functional requirements](nfr.md)
- [Milestones](milestones.md), [Definition of Done](definition-of-done.md)
- [Risks and assumptions](risks.md), [Open questions](open-questions.md)

## Functional requirements

- [FR-1 Upload command (P0)](fr-01-upload.md)
- [FR-2 File format handling (P0)](fr-02-formats.md)
- [FR-3 Deduplication and ledger (P0)](fr-03-dedup-ledger.md)
- [FR-4 EXIF extraction (P0)](fr-04-exif.md)
- [FR-5 Data model and JSON output (P0)](fr-05-data-model.md)
- [FR-6 S3 and CDN (P0)](fr-06-s3-cdn.md)
- [FR-7 Offline admin tool (P0)](fr-07-admin.md)
- [FR-8 Public gallery site (P0)](fr-08-site.md)
- [FR-8.1 Thumbnail wall page layout (P0)](fr-08-1-gallery-layout.md)
- [FR-8.2 Original download (P1)](fr-08-2-original-download.md)
- [FR-9 Build and deploy (P1)](fr-09-build-deploy.md)
- [FR-10 First bulk upload of local photos (P0)](fr-10-initial-upload.md)
- [FR-11 Likes and comments (P1)](fr-11-giscus.md)
- [FR-12 UI template and design system (P0)](fr-12-ui.md)
- [FR-13 Localization (L10n) (P0: string extraction; P1: English translation)](fr-13-l10n.md)
- [FR-14 Photo licenses (Creative Commons) (P0)](fr-14-license.md)
- [FR-15 Incremental sync from state snapshots (P0)](fr-15-sync.md)
- [FR-16 View count per photo (P1)](fr-16-view-count.md)
- [FR-17 Statistics page (P1)](fr-17-stats-page.md)
