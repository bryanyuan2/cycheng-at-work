# W5 verification runbook

Ordered steps for the owner to run the whole of wave 5 (`docs/tasks/w5-verify.md`) on their own
machine. Each step names its record file; fill in the record while you run the step.

Status: **in progress** (2026-12-23).

- Phase 1: steps 1 to 7 done, except the budget notification test of step 3 (it waits for the
  first charges). The CLI identity is an IAM Identity Center permission set (no long-term keys); the
  admin profile is Identity Center `AdministratorAccess`. CloudFront accepted the distribution once
  AWS had verified the account; the bucket policy limits it to the four public prefixes.
- Phase 2: Discussions on, the seven repository variables set (Giscus uses the default
  "Announcements" category), Pages source "GitHub Actions" (`github-pages` environment created),
  branch protection checked, Giscus GitHub App installed on this repository only (giscus.app
  returns the same repo id and category id as the variables).
- Phase 3: steps 11, 12 (secret scan run 1), 13 and 14 done ([batch-50.md](batch-50.md),
  [done-criteria.md](done-criteria.md#real-aws), [nfr.md](nfr.md)); step 15 done: PR #76 merged, the
  first deploy passed AC-9.1.
- Phase 4: step 16 done except the browser download click of AC-8.25 (left for Phase 6 with AC-6.7).
- Phase 5: step 17 done (full upload, 2155 photos, AC-10.1 and AC-10.2 pass); step 18 done (no tags 2155 = 2155); step 19 done (refresh-meta, empty diff); step 20 is this PR.
- Phase 6: steps 21 (deploy failure drill), 23 (EXIF 50/50), 24 (NFR sections 1, 2, 3, 5) and 25
  (e2e on `main`) done; step 22 (devices) and NFR section 4 wait for the owner.
- Phase 7: step 28 done (comment export, 0 discussions so far); step 26 S3 copy checked (2155,
  `GLACIER_IR`); step 26 local backup and step 27 (restore drill) skipped for now by the owner.

## Ground rules

- `docs/` is public. Before pasting output into a record, redact absolute local paths
  (`<source>/IMG_0001.jpg`), the bucket name (`<bucket>`), the AWS account id (`<account-id>`), the
  CloudFront domain and id (`<distribution-domain>`, `<distribution-id>`), IAM ARNs and precise
  coordinates.
- Screenshots of real photos or of pages that show a map stay outside the repo. A record lists their
  file name and SHA-256 (`shasum -a 256 <file>`).
- The filled-in bucket policy, the filled-in IAM policy and `.env` are never committed. Keep the
  filled-in JSON files outside the repo (for example in a temp directory).
- All `data/` changes happen on the `task/w5-verify` branch and reach `main` only through a PR with
  a green CI. The site deploys only from `main`, so every "deployed site" check comes after a merge.

## Placeholders used in the records

| Placeholder | Meaning |
| --- | --- |
| `<source>` | The full local photo folder (the upload source) |
| `<batch>` | The separate folder with copies of the 50 test photos |
| `<backup>` | The owner's local backup of the originals (separate from `<source>`) |
| `<bucket>`, `<region>`, `<account-id>` | The gallery bucket, its region, the AWS account |
| `<distribution-id>`, `<distribution-domain>`, `<distribution-arn>` | The CloudFront distribution |
| `<cli-profile>` | AWS profile with the least-privilege CLI policy (`packages/cli/aws/iam-policy.template.json`) |
| `<admin-profile>` | AWS profile with admin rights, used only for setup and the restore drill |
| `<user>`, `<repo>` | GitHub owner and repository |
| `<site-url>` | Site origin, for example `https://<user>.github.io` |
| `<base>` | Site base path, for example `/<repo>/` (or `/` for a `<user>.github.io` repository) |
| `<id>` | A 32-character photo id (MD5) |

Values for this repository (public, so they may appear in records): `<user>` = `bryanyuan2`,
`<repo>` = `cycheng-at-work`, `<site-url>` = `https://bryanyuan2.github.io`, `<base>` =
`/cycheng-at-work/`. The live site is `https://bryanyuan2.github.io/cycheng-at-work/`.

## Tools needed once

- Node.js LTS and `npm ci` at the repo root (also enables the git hooks)
- AWS CLI v2, `exiftool`, `curl`, `md5` (macOS) or `md5sum`, `shasum`
- A signed-in `gh` CLI
- Google Chrome for `npm run e2e` (or `npx playwright install chromium` and `PW_CHANNEL=chromium`)

## Helper scripts

The scripts in `scripts/photos/` (the same ones every later photo upload uses, see the root README
"One command per batch") wrap the repeated checks. Each reads `.env`, prints a few lines or a markdown
table, and redacts `<source>`, `<bucket>`, `<distribution-domain>`, account ids in ARNs and home
paths, so the output can go into the records as is. An agent runs the steps with the `/w5-step`
skill, which builds on `/upload-photos`.

| Script | Use | Steps |
| --- | --- | --- |
| `batch.mjs <folder> [--dry-run]` | Inventory, dry run, upload, sync and the checks below in one run; not for step 17, which needs the planned interruption | later batches |
| `inventory.mjs <source> [--exif] [--md5] [--list]` | Files per extension, supported count, size; with `--exif` the GPS, no-date, no-camera, small and large counts; with `--md5` byte-identical copies and how many are already uploaded | 13, 17 |
| `upload-run.mjs <source> [--dry-run] [--retry-failed] [--refresh-meta] [--interrupt-after N]` | Runs the upload with the full log in `.cache/upload-logs/`, prints progress every 100 photos and the summary with lists cut to 20 names; `--interrupt-after N` sends Ctrl+C after N photos | 13, 17, 19 |
| `state.mjs [--s3]` | Records, ledger (latest per MD5) and sync snapshot agree; with `--s3` the object count per prefix and `downloads/` = the public downloadable photos | 13, 16, 17, 20 |
| `cdn-check.mjs [--id <id>]` | AC-6.1, AC-6.2, AC-6.6, the download copy (attachment, MD5) or AC-8.26 for a non-downloadable photo, and no EXIF in the resized images | 14, 16 |
| `exif-check.mjs <source> [--sample 50] [--seed N]` | The rows of [exif-comparison.md](exif-comparison.md) from an independent `exiftool` read; places only as match or mismatch | 23 |

## Steps

### Phase 1: AWS setup

1. **Account-level Block Public Access.** With `<admin-profile>`:
   `aws s3control put-public-access-block --account-id <account-id> --public-access-block-configuration file://packages/cli/aws/public-access-block.json`.
   Record: [done-criteria.md](done-criteria.md#ac-66-direct-s3-access-gets-403).
2. **Bucket.** Create `<bucket>` in `<region>` (`aws s3api create-bucket ...`; keep the default
   Object Ownership "bucket owner enforced", so ACLs are disabled), then apply the bucket-level Block
   Public Access:
   `aws s3api put-public-access-block --bucket <bucket> --public-access-block-configuration file://packages/cli/aws/public-access-block.json`.
3. **AWS Budgets at USD 5 a month** with an email notification, then one notification test (see the
   record for how). Record: [done-criteria.md](done-criteria.md#ac-63-aws-budgets-alert).
4. **CloudFront distribution.** Origin: the bucket's REST endpoint
   (`<bucket>.s3.<region>.amazonaws.com`, not the website endpoint), with an Origin Access Control
   (sign requests: always). Viewer protocol: redirect HTTP to HTTPS. Cache policy:
   `CachingOptimized` (it honours the objects' `Cache-Control`: one year for resized images,
   300 seconds for `downloads/`). No CORS and no response headers policy are needed for v1 (FR-6).
   Note `<distribution-id>`, `<distribution-arn>` and `<distribution-domain>`.
   **The domain is needed before step 9 (`VITE_CDN_BASE_URL`) and before the admin tool can fall back
   to CDN thumbnails (`.env`).**
5. **Bucket policy.** Copy `packages/cli/aws/bucket-policy.template.json` to a temp directory
   outside the repo, replace `${BUCKET}` and `${DISTRIBUTION_ARN}`, and apply it:
   `aws s3api put-bucket-policy --bucket <bucket> --policy file://<tmp>/bucket-policy.json`.
   It grants CloudFront `s3:GetObject` on `thumb/`, `medium/`, `large/` and `downloads/` only.
6. **CLI credentials.** Create an IAM user or role for the CLI, copy
   `packages/cli/aws/iam-policy.template.json` outside the repo, replace `${BUCKET}`, attach it, and
   configure `<cli-profile>` locally. Record:
   [done-criteria.md](done-criteria.md#iam-policy-attached-before-the-first-real-sync).
7. **Local `.env`** at the repo root (git-ignored; never committed). The CLI loads it on start, and
   the admin tool reads `VITE_CDN_BASE_URL` from it:

   ```sh
   GALLERY_S3_BUCKET=<bucket>
   AWS_REGION=<region>
   AWS_PROFILE=<cli-profile>
   VITE_CDN_BASE_URL=https://<distribution-domain>
   ```

### Phase 2: GitHub setup

State on 2026-12-23 (read with `gh`): Pages is not enabled (`gh api repos/bryanyuan2/cycheng-at-work/pages`
returns 404), no repository variable is set, and every Deploy run on `main` fails at "Validate data"
(no `data/index.json`). That failure is expected until step 15.

Phase 2 can run together with Phase 1: only `VITE_CDN_BASE_URL` in step 9 waits for the CloudFront
domain of step 4. Set every variable before step 15, the first deploy that can succeed; a variable
left empty builds a site without it (no CDN images, no comments, no share previews).

8. **Discussions and Giscus.** On the public repository: enable Discussions, create or choose the
   category for photo comments (an "Announcements" type category keeps new discussions to Giscus),
   install the Giscus GitHub App for this repository only, and read the repo id and category id from
   https://giscus.app.
9. **Repository variables** (Settings, Secrets and variables, Actions, Variables):
   `VITE_BASE_PATH=<base>`, `VITE_CDN_BASE_URL=https://<distribution-domain>` (needs step 4),
   `VITE_SITE_URL=<site-url>` (origin only, no base path, no trailing slash),
   `VITE_GISCUS_REPO=<user>/<repo>`, `VITE_GISCUS_REPO_ID`, `VITE_GISCUS_CATEGORY`,
   `VITE_GISCUS_CATEGORY_ID` (need step 8). `VITE_BASE_PATH` must keep both slashes: with `/` the
   assets and routes of the project site break. With `gh`:

   ```sh
   gh variable set VITE_BASE_PATH --body "/cycheng-at-work/" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_SITE_URL --body "https://bryanyuan2.github.io" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_GISCUS_REPO --body "bryanyuan2/cycheng-at-work" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_GISCUS_REPO_ID --body "<repo id from giscus.app>" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_GISCUS_CATEGORY --body "<category name>" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_GISCUS_CATEGORY_ID --body "<category id from giscus.app>" -R bryanyuan2/cycheng-at-work
   gh variable set VITE_CDN_BASE_URL --body "https://<distribution-domain>" -R bryanyuan2/cycheng-at-work
   gh variable list -R bryanyuan2/cycheng-at-work
   ```

   The CloudFront domain is not a secret (every public image URL carries it), but records still
   write it as `<distribution-domain>`.
10. **Pages source** set to "GitHub Actions" (Settings, Pages, Build and deployment, Source); this
    also creates the `github-pages` environment the deploy job uses. Check it with
    `gh api repos/bryanyuan2/cycheng-at-work/pages -q .build_type` (expect `workflow`). Check branch
    protection on `main` (required check `ci`, branch up to date before merging, no direct or force
    pushes). Record: [done-criteria.md](done-criteria.md#branch-protection-on-main).

### Phase 3: data and the 50-photo batch

11. **`data/config.json`** on `task/w5-verify`, written by hand before any upload:

    ```json
    {
      "defaultLicense": "by-nc-sa",
      "creatorName": "bryanyuan2",
      "creatorUrl": "https://bryanyuan2.github.io"
    }
    ```

    Create it before the first upload: the upload computes `data/index.json` from it, and the site
    build fails when `index.json` differs from what `config.json` gives (`packages/site/README.md`,
    "Data step").

    Also write `data/common-tags.json` with the initial common tags (normalized, sorted by name; the
    admin tool maintains it afterwards):

    ```json
    [
      "hackathon",
      "returning yahoo",
      "snv trip",
      "sports day",
      "summer intern",
      "when i was an intern",
      "year end party",
      "yahoo office",
      "路上遇到系列"
    ]
    ```
12. **Secret scan** before the first push of the branch. Record:
    [secret-scan.md](secret-scan.md).
13. **50-photo test batch**: dry run, real run, rerun (adds 0). Record:
    [batch-50.md](batch-50.md).
14. **Resized image checks on the batch**: AC-6.1, AC-6.2, AC-6.6 and "resized images carry no EXIF".
    Records: [done-criteria.md](done-criteria.md#real-aws) and [nfr.md](nfr.md).
15. **Commit the batch data, open the PR, merge after a green CI.** The deploy workflow runs
    `scripts/validate-data.mjs`, which needs `data/index.json`, so this is the first deploy that can
    succeed. Before merging, `gh variable list` shows all seven variables of step 9 and Pages is on
    (step 10). After the deploy, `https://bryanyuan2.github.io/cycheng-at-work/` shows the 50 photos. Record AC-9.1 here: [done-criteria.md](done-criteria.md#ac-91-deployed-within-10-minutes).

### Phase 4: downloads and sync

16. **Download copies**: every upload is downloadable by default, so `npm run sync -- --dry-run`,
    then `npm run sync` copies every public photo (deletes need `y`, or `--yes` without a terminal); merge; check AC-8.25, AC-6.7; turn 30 off, sync and
    check AC-6.5, AC-8.26, AC-8.27; turn them on again and sync. Record:
    [done-criteria.md](done-criteria.md#ac-65-ac-825-ac-826-ac-827-download-copies).

### Phase 5: full upload

17. **Full upload** of `<source>` with one deliberate interruption (Ctrl+C) and a rerun; the 50 batch
    photos must be skipped as duplicates. Records: [full-upload.md](full-upload.md) and
    [done-criteria.md](done-criteria.md#ac-101-ac-102-full-upload-in-batches).
18. **Admin "no tags" count** (AC-10.3). Record:
    [done-criteria.md](done-criteria.md#ac-103-no-tags-count).
19. **Refresh-meta run** (AC-1.7, AC-4.10). Record:
    [done-criteria.md](done-criteria.md#ac-17-and-ac-410-refresh-meta-on-the-real-library).
20. **Commit, PR, merge, deploy.** Large data may be split into several PRs.

### Phase 6: checks on the deployed site and devices

21. **Deploy failure drill** (AC-9.2). Record:
    [done-criteria.md](done-criteria.md#ac-92-a-failed-build-keeps-the-live-version).
22. **Devices, browsers, Giscus, share previews, English layout and themes** (AC-7.2, AC-8.6,
    AC-8.12, AC-11.1, AC-11.8). Record: [done-criteria.md](done-criteria.md#manual).
23. **EXIF comparison of 50 sampled photos.** Record: [exif-comparison.md](exif-comparison.md).
24. **NFR pass** (JSON sizes, no EXIF in resized images, GPS decimals, browser matrix, filter timing).
    Record: [nfr.md](nfr.md).
25. **`npm run e2e` on `main`** with `CI` unset. Record:
    [done-criteria.md](done-criteria.md#npm-run-e2e-on-main).

### Phase 7: backup and restore

26. **Two copies of the originals.** Record: [two-copies.md](two-copies.md).
27. **Restore drill** (uses `<admin-profile>`: the CLI policy does not grant the `restore-drill/`
    prefix). Record: [restore-drill.md](restore-drill.md).
28. **Comment and like backup.** Record: [comment-backup.md](comment-backup.md).

### Phase 8: closing

29. **Secret scan again** over the final history. Record: [secret-scan.md](secret-scan.md).
30. **P0 and P1 status.** Record: [p0-p1-status.md](p0-p1-status.md).
31. **English locale review.** Record: [locale-review.md](locale-review.md).
32. **Open questions.** Record: [open-questions.md](open-questions.md).
33. **Root `README.md`** checked against the real run. Record: [readme-update.md](readme-update.md).
34. **Definition of Done C.** Record: [dod-c.md](dod-c.md).
35. **Tick the Done criteria** in `docs/tasks/w5-verify.md` only once every record holds its result.

## Record files

| File | Deliverable |
| --- | --- |
| [batch-50.md](batch-50.md) | Run record of the 50-photo test batch |
| [full-upload.md](full-upload.md) | Summary check of the full upload |
| [restore-drill.md](restore-drill.md) | Restore drill |
| [exif-comparison.md](exif-comparison.md) | EXIF comparison of 50 sampled photos |
| [two-copies.md](two-copies.md) | Two copies of the originals |
| [nfr.md](nfr.md) | NFR pass |
| [secret-scan.md](secret-scan.md) | Secret scan of the repo and its history |
| [p0-p1-status.md](p0-p1-status.md) | P0 and P1 status |
| [locale-review.md](locale-review.md) | English locale review |
| [open-questions.md](open-questions.md) | Open questions with owner decisions |
| [comment-backup.md](comment-backup.md) | Comment and like backup |
| [readme-update.md](readme-update.md) | Root README update |
| [dod-c.md](dod-c.md) | Definition of Done C checklist |
| [done-criteria.md](done-criteria.md) | Every Done criterion of the task file (real-aws, manual, overall) |
