# cycheng-at-work photo gallery (Flickr replacement): product requirements ticket

| Field | Value |
| --- | --- |
| Ticket ID | TBD |
| Type | Epic |
| Status | Draft |
| Priority | P0 |
| Created | 2026-12-21 |
| Owner | TBD |

## 1. Background and goals

About 5000 photos are kept on a paid Flickr plan today, with about 30 to 50 new photos a month. To save the yearly fee, we want a self-hosted setup: originals and resized display images in AWS S3, the gallery as a static site on GitHub Pages, no database, and all gallery data managed as local JSON.

**Goals**

- G1: Replace the paid Flickr plan, at a yearly total cost clearly below the Flickr fee.
- G2: Keep every original permanently and generate display images in several sizes automatically.
- G3: No database and no always-on backend for gallery data: only a static site plus JSON.
- G4: An offline admin tool to manage tags and other metadata, one photo at a time or in batches.
- G5: Browse and filter by year, tag, place and other criteria.
- G6: Likes and comments through Giscus (GitHub Discussions), with no self-hosted database.

## 2. Users

| Role | Description |
| --- | --- |
| Owner | The only administrator; runs the upload command and the offline admin tool locally. |
| Visitor | Browses the public site without signing in; likes and comments need a GitHub sign-in. |

## 3. System overview

**Daily flow**: local photo folder → `npm run upload` (EXIF, resizing, upload to S3, update JSON) → `npm run admin` (edit tags offline) → `npm run sync` (when changes affect S3) → git push → GitHub Actions build → live on GitHub Pages.

| Package | Responsibility |
| --- | --- |
| shared | Types, zod schemas, JSON read and write, tag normalization |
| cli | Upload command (scan, deduplicate, EXIF, resize, S3, write JSON and ledger) |
| admin | React offline admin tool; runs only locally, never deployed |
| site | React public gallery site, deployed to GitHub Pages |
| ui | Shared Tailwind CSS design tokens and React components for admin and site |
| locales | Separately maintained locale files (zh-TW, en), apart from templates and components, shared by admin and site |

Technology: React, Vite, TypeScript, Tailwind CSS, React Router, i18next and react-i18next, Zustand, zod, Fastify (local API), sharp, exifr, exiftool-vendored, AWS SDK v3, Leaflet and OpenStreetMap, Giscus (comments and likes).
