# W5 verification and full upload

> Wave: 5 · Suggested model: strong (review) plus your own runs

## Goal

Run the 50-photo test batch, the full upload and the overall launch checks against real AWS. You run this step; the agent only reviews and organizes the records.

## Files to read

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-01-upload.md`
- `docs/spec/fr-04-exif.md`
- `docs/spec/fr-06-s3-cdn.md`
- `docs/spec/fr-07-admin.md`
- `docs/spec/fr-08-site.md`
- `docs/spec/fr-08-2-original-download.md`
- `docs/spec/fr-09-build-deploy.md`
- `docs/spec/fr-10-initial-upload.md`
- `docs/spec/fr-11-giscus.md`
- `docs/spec/fr-14-license.md`
- `docs/spec/fr-15-sync.md`
- `docs/spec/nfr.md`
- `docs/spec/definition-of-done.md`
- `docs/spec/milestones.md`

## Editable directories

- `docs/` (verification records under `docs/verification/w5/`)
- `data/` (only through `npm run upload`, `npm run sync`, `npm run sync-downloads`, the admin tool, and the one hand-written `data/config.json` below)
- `README.md` (root: daily workflow, environment setup, restore steps)

The upload, sync and admin runs happen on the `task/w5-verify` branch. Their `data/` changes and the records reach `main` through that branch's PR (one PR, or one per run if it grows large), merged only with a green CI like any other change.

## Do not modify

- Code

## Before the first upload

- `data/config.json` exists with `defaultLicense` `by-nc-sa`, `creatorName` `bryanyuan2` and `creatorUrl` `https://bryanyuan2.github.io` (FR-14; without it the upload applies the schema defaults and the author line is skipped).
- `data/common-tags.json` exists with the owner's initial common tags (FR-5, FR-7; decided 2026-12-22), normalized: `hackathon`, `returning yahoo`, `snv trip`, `sports day`, `summer intern`, `when i was an intern`, `year end party`, `yahoo office`, `路上遇到系列`.
- Waves 4.1, 4.2 and 4.3 (UI changes, downloads on by default, common tags, the EXIF table) are merged before the first upload: every upload is then downloadable by default (FR-8.2).
- Originals use Glacier Instant Retrieval (FR-6). The upload's storage class constant (`ORIGINAL_STORAGE_CLASS` in `packages/cli/src/upload/store.ts`) must be `GLACIER_IR`; that code change lands in its own fix PR before W5, not in this task.
- AWS Budgets alert at USD 5 a month (FR-6).
- Giscus and GitHub Pages set up as in `docs/tasks/HANDOFF.md` "Before you start".

## Privacy of the records

`docs/` is public. Records keep command output with absolute local paths, the bucket name, account ids and coordinates redacted (for example `<source>/IMG_0001.jpg`, `<bucket>`). Screenshots of real photos or of pages showing a map stay outside the repo; the record lists their file name and SHA-256 instead. The filled-in IAM policy and `.env` are never committed.

## Deliverables

Everything under `docs/verification/w5/`, one Markdown file per item:

- Run record of the 50-photo test batch. The batch is a separate folder holding copies of 50 photos from the source, chosen to cover every format the source actually holds (JPEG, PNG; GIF must appear under "skipped as unsupported"), at least one photo with GPS, one without EXIF, and one smaller than 2048 px.
- Summary check of the full upload (about 2000 photos): total files = added + skipped as duplicates + skipped as unsupported + failed, and the added count equals the records in `data/photos-*.json`.
- Restore drill record, following the procedure below.
- EXIF comparison of 50 photos sampled on the deployed site against the originals read with `exiftool`: date taken, place (reduced coordinates), focal length, aperture, shutter speed, ISO and exposure compensation.
- Evidence of two copies of the originals: S3 object count under `originals/` and the owner's local backup (location described without its absolute path, file count and total size).
- NFR pass: JSON size per year file and `index.json` within the `nfr.md` limits; resized images carry no EXIF (`exiftool` on one `thumb/`, `medium/` and `large/` object); public GPS has at most 3 decimals; the browser matrix from the manual checks below; filter timing from the perf spec.
- Secret scan of the repo and its history (for example `git log -p --all | grep -E` over AWS key, secret and token patterns, plus a search for absolute home paths), with zero hits or each hit explained.
- P0 and P1 status: every P0 AC in `docs/tasks/ac-status.md` is `auto-pass`, `pass` or has its record here; every P1 item is done or scheduled for a later version, with the reason.
- English locale review: `locales/en.json` read end to end, with the corrections made (through `node scripts/locale-key.mjs`, in a separate PR if keys change).
- Open questions: each remaining entry in `docs/spec/open-questions.md` has an owner decision written back.
- Comment and like backup (nfr.md): either one export through the GitHub API recorded, or a note that it is scheduled for later and why.
- Root `README.md` updated: daily workflow, environment setup and restore steps (including the restore procedure below).
- Item-by-item checklist for Definition of Done C, each item linking its record.

### Restore drill procedure

1. Pick 10 photos from `data/ledger.jsonl` (the record keeps their ids and MD5s, not their local paths); include at least one file over 8 MB.
2. Copy their originals from the local backup to a scratch prefix in the bucket: `aws s3 cp <backup>/<file> s3://<bucket>/restore-drill/<file>`.
3. Download each copy back to a temp directory and compute its MD5 (`md5 -q` or `md5sum`). Do not use the S3 ETag: multipart uploads have ETags that are not MD5s.
4. Every MD5 must equal the ledger MD5 of that photo. Record the 10 ids, their MD5s and the result.
5. Delete the scratch prefix (`aws s3 rm --recursive s3://<bucket>/restore-drill/`) and record that it is empty.

## Done criteria

You run the list below yourself; the agent only organizes the records. Every item needs its result (command output or screenshot, under the privacy rule above).

**real-aws (needs real AWS)**

- AC-6.1: anonymous requests to `originals/` get 403
- AC-6.2: resized images are anonymously accessible, with immutable in the headers
- AC-6.3: AWS Budgets alert at USD 5 a month created and notification tested
- Before the first real sync: attach `packages/cli/aws/iam-policy.template.json` (bucket name filled in) to the CLI credentials; a sync run that checks a missing download key treats it as absent instead of failing with AccessDenied
- AC-6.5: `downloads/` holds only downloadable photos; revoked ones stop working within 5 minutes
- AC-6.6: direct S3 access, bypassing CloudFront, gets 403
- AC-6.7: no CORS errors on the deployed site; downloads start directly
- AC-8.25, 8.26, 8.27: downloaded file MD5 and name, 403 or 404, every public photo copied after the first sync, then 30 revoked and restored
- AC-10.1, AC-10.2: full upload, run in at least two batches (the 50-photo batch, then the full folder, whose rerun of those 50 adds 0)
- AC-10.3: after the full upload, the admin tool's "no tags" count equals the number of records with empty `tags`
- AC-1.7 and AC-4.10 on the real library: `npm run upload -- <source> --refresh-meta` over photos uploaded before W4 fills the six shooting fields; `git diff -- data/` changes only `exif` keys, and no title, tag or license

**manual (real devices and real GitHub)**

- AC-7.2 (scrolling at 50 fps), AC-8.6 (iOS Safari, Android Chrome), AC-8.12 (messaging app previews)
- AC-9.1 (deployed within 10 minutes), AC-9.2 (a failed build does not overwrite the live version)
- AC-11.1, AC-11.8 (real GitHub sign-in and comments)
- AC-16.9 (view count on the deployed site: first visit, reload, second browser, a newly published photo), after the owner has deployed the service and set `VITE_COUNTER_URL`
- AC-17.12 (statistics page: the first run by hand, the branch `stats`, the numbers on `/stats`, the next scheduled run), after the owner has set the Cloudflare token and account id
- Share preview pages on GitHub Pages: `/photo/<id>` redirects to `/photo/<id>/` and the photo page renders there; the copy link button still copies a working URL
- EXIF table (AC-8.46 to 8.48) on a real phone (iOS Safari, Android Chrome) in both languages and both themes: readable, no horizontal scroll, values match the summary lines
- Progressive photo loading (AC-8.50, AC-8.51) on a real phone and in desktop Chrome with Slow 4G throttling: opened from the wall and from a direct link, the blurred small image shows at once, then the sharp large image with no visible jump
- Visual check of the English layout, visual color comparison, and site and admin side by side in light and dark themes

**Overall**

- Every deliverable above, under `docs/verification/w5/`
- Every item of Definition of Done C
- `npm run e2e` passes on `main` (Playwright specs in `e2e/`, which CI does not run). Playwright uses the installed Google Chrome; with `npx playwright install chromium` instead, set `PW_CHANNEL=chromium`. Run it on your own machine without `CI` set, so `e2e/site/perf.spec.ts` asserts the AC-8.2 filter timing instead of skipping; record that the perf spec ran and passed
- Branch protection on `main` still on: required check `ci`, branch must be up to date before merging, no direct pushes or force pushes (screenshot)

## Out of scope

- New feature development
- Code changes, including the storage class constant (its own fix PR before W5)

## Checklist

- [ ] No changes outside "Editable directories"
- [ ] No absolute local path, bucket name, account id or precise coordinate in any committed record

## Preparation pass

Done by the agent before the owner's real runs (owner decision). Nothing below has been run against
real AWS, real devices or real GitHub, no `data/` file was created, and no Done criterion is ticked.

Prepared:

- `docs/verification/w5/README.md`: ordered runbook for the whole wave (AWS setup, CloudFront,
  Budgets, GitHub Discussions, Giscus, repository variables, Pages, `data/config.json`, the 50-photo
  batch, downloads and sync, the full upload, refresh-meta, deploy, manual checks, restore drill,
  DoD C), each step linking its record.
- One record template per deliverable under `docs/verification/w5/`: `batch-50.md`,
  `full-upload.md`, `restore-drill.md`, `exif-comparison.md`, `two-copies.md`, `nfr.md`,
  `secret-scan.md`, `p0-p1-status.md`, `locale-review.md`, `open-questions.md`, `comment-backup.md`,
  `readme-update.md`, `dod-c.md`, plus `done-criteria.md` for every Done criterion. Result fields are
  empty.
- Root `README.md`: environment setup, daily workflow and restore steps from the code and templates;
  unconfirmed items are marked "to be confirmed by the real run".

Findings for the owner's runs:

- The restore drill writes to `restore-drill/`, which `packages/cli/aws/iam-policy.template.json`
  does not grant; run it with admin credentials (or a temporary statement).
- No photo exists that was uploaded before W4, so the AC-1.7 / AC-4.10 refresh-meta run on the real
  library is expected to give an empty `git diff -- data/`.
- AC-9.2 needs a merged change on `main` that fails the deploy (the deploy runs only on pushes to
  `main`, and CI does not run data validation or the build), followed by a revert PR.
- The deploy fails until `data/index.json` exists (`scripts/validate-data.mjs`), so the first
  successful deploy is the merge of the 50-photo batch.

Pending: every real run and every result in the records, then the Done criteria above.
