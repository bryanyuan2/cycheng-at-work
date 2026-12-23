# W5 Done criteria record

Every Done criterion of `docs/tasks/w5-verify.md`, with what to run, what to paste back and the pass
condition. Runbook order: [README.md](README.md). Redact per the privacy rule (`<bucket>`,
`<distribution-domain>`, `<account-id>`, `<source>`, no precise coordinates).

Status: **in progress**. Results are filled in as each runbook step runs; an empty "Result" has not run yet.

Shorthand used below:

```sh
CDN=https://<distribution-domain>
S3=https://<bucket>.s3.<region>.amazonaws.com
```

Pick `<id>` values from `data/photos-*.json`; `<original-key>` is that photo's `original.key`
(`originals/YYYY/MM/<id>.<ext>`) and `<download-key>` the same path under `downloads/`.

## real-aws

### AC-6.1 anonymous requests to originals get 403

Run (unsigned, no credentials), once before and once after any photo is made downloadable:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' "$CDN/<original-key>"
curl -sS -o /dev/null -w '%{http_code}\n' "$S3/<original-key>"
```

Paste back: the two status codes for each run, with the key redacted to `originals/YYYY/MM/<id>.<ext>`.

Pass condition (AC-6.1): every code is 403, also for a photo whose `downloadable` is true.

Result: first run pass, 2026-12-23 (photo `2cf2aaa283e0f6c62df5029a63fac8fb`, `downloadable: true`, no download copy yet).

```
$CDN/originals/2016/03/<id>.jpg  403
$S3/originals/2016/03/<id>.jpg   403
```

Second run pass, 2026-12-23, after the first sync (same photo, its download copy present):

```
$CDN/originals/2016/03/<id>.jpg  403
$S3/originals/2016/03/<id>.jpg   403
```

### AC-6.2 resized images are public with the immutable cache header

Run:

```sh
for size in thumb medium large; do curl -sS -D - -o /dev/null "$CDN/$size/<id>.webp" | grep -iE '^(HTTP|cache-control|content-type)'; done
```

Paste back: the three header blocks.

Pass condition (AC-6.2): each is `200` with `cache-control: public, max-age=31536000, immutable`.

Result: pass, 2026-12-23 (photo `2cf2aaa283e0f6c62df5029a63fac8fb`).

```
-- thumb
HTTP/2 200
content-type: image/webp
cache-control: public, max-age=31536000, immutable
-- medium
HTTP/2 200
content-type: image/webp
cache-control: public, max-age=31536000, immutable
-- large
HTTP/2 200
content-type: image/webp
cache-control: public, max-age=31536000, immutable
```

### AC-6.3 AWS Budgets alert

Run:

```sh
aws budgets describe-budgets --account-id <account-id> --profile <admin-profile> \
  --query 'Budgets[].{name:BudgetName,limit:BudgetLimit,unit:TimeUnit,type:BudgetType}'
aws budgets describe-notifications-for-budget --account-id <account-id> --budget-name <budget-name> --profile <admin-profile>
```

Notification test: AWS Budgets has no "send test" button. Add a temporary second notification on the
same budget with a threshold already exceeded (for example ACTUAL greater than 0.01 percent, or a
temporary budget of USD 0.01), wait for the email (budgets are evaluated a few times a day), then
remove the temporary notification or budget. An ACTUAL threshold fires only once the month's actual
spend is above USD 0.00: check it in Cost Explorer first, and if it is still 0, use a FORECASTED
threshold or wait until the first charges appear.

Paste back: the budget name, limit `5.0 USD`, time unit `MONTHLY`, the notification list (email
redacted to `<email>`), and the date and subject of the test email (no screenshot of the inbox needed;
if one is taken, list its file name and SHA-256 only).

Pass condition (AC-6.3): a monthly cost budget of USD 5 with an email notification exists, and one
notification email was received.

Result:

### IAM policy attached before the first real sync

Run:

```sh
aws iam list-attached-user-policies --user-name <cli-user> --profile <admin-profile>   # or list-attached-role-policies
aws s3api head-object --bucket <bucket> --key downloads/does-not-exist.jpg --profile <cli-profile>; echo "exit $?"
npm run sync -- --dry-run
```

Paste back: the attached policy name (ARN redacted), the `head-object` error line, and the dry-run
output (keys redacted to `<id>`).

Pass condition: the policy from `packages/cli/aws/iam-policy.template.json` is attached; `head-object`
on a missing `downloads/` key reports 404 (Not Found), not 403; the dry run finishes without
`AccessDenied`.

Result: pass, 2026-12-23.

- The CLI identity is the IAM Identity Center permission set `GalleryCli` (a role, no long-term
  keys, 12-hour sessions) with `packages/cli/aws/iam-policy.template.json` (`${BUCKET}` filled in,
  kept outside the repo) as its inline policy, assigned to the owner's user on the account. So
  `list-attached-user-policies` does not apply; `aws sso-admin get-inline-policy-for-permission-set`
  shows the policy.
- As `<cli-profile>`: `head-object` on `downloads/does-not-exist.jpg` gives
  `An error occurred (404) when calling the HeadObject operation: Not Found`.
- `npm run sync -- --dry-run` (after the 50-photo batch): `no sync snapshot: comparing S3 in full`,
  `Dry run: nothing was changed.`, `Would add (50):` followed by `downloads/<yyyy>/<mm>/<id>.jpg`
  keys; exit 0, no `AccessDenied`.
- Extra checks as `<cli-profile>`: `PutObject` outside the five prefixes, `GetBucketPolicy` and
  `ListBuckets` are all `AccessDenied`.

### AC-6.5, AC-8.25, AC-8.26, AC-8.27 download copies

Every uploaded photo is downloadable by default (FR-8.2, W4.1), so this starts from "all on" and turns
30 off and on again. `<public>` is the number of public photos (`hidden: false`) in `data/`.

Steps:

1. After the upload, `npm run sync -- --dry-run`, then `npm run sync`.
2. `aws s3 ls s3://<bucket>/downloads/ --recursive --profile <cli-profile> | wc -l` (expected `<public>`).
3. Commit, PR, merge; after the deploy open a photo page and click "Download original".
   `md5 -q <downloaded-file>` and `md5 -q <source>/<file>`; note the file name the browser saved.
4. `npm run admin`; select 30 photos, set "original download" off, save, `npm run sync` (answer `y`; without a terminal, for example from an agent, pass `--yes`),
   note the time, then poll one of the 30 every 30 seconds until the CDN answers 403 or 404:
   `while true; do date +%T; curl -sS -o /dev/null -w '%{http_code}\n' "$CDN/<download-key>"; sleep 30; done`
5. `aws s3 ls s3://<bucket>/downloads/ --recursive --profile <cli-profile> | wc -l` (expected
   `<public>` - 30).
6. For one of the 30 (now not downloadable): `curl -sS -o /dev/null -w '%{http_code}\n' "$CDN/<download-key>"`
   and `curl ... "$CDN/<original-key>"`.
7. In the admin tool turn the 30 on again, confirm the GPS prompt if shown, save, `npm run sync`, and
   count `downloads/` again (expected `<public>`).

Paste back: `<public>`, the three sync summaries (`Processed photos`, `Added`, `Removed`), the three
object counts, the two MD5s and the saved file name, the poll log of step 4 (times and codes), and the
status codes of step 6.

Pass conditions:

- AC-8.27: after the first sync `downloads/` holds one object per public photo; after turning 30 off
  and syncing it holds 30 fewer and the URL stops working within 5 minutes, with every other copy
  untouched; after turning them on again and syncing it holds one per public photo again.
- AC-6.5: only downloadable photos have a `downloads/` object; another photo's `downloads/` URL is 403
  or 404; a revoked one is 403 or 404 within 5 minutes.
- AC-8.25: the downloaded file's MD5 equals the original's, its name is `original.name`, and the
  browser saved it without opening a preview.
- AC-8.26: a non-downloadable photo's `downloads/` URL is 403 or 404, and its `originals/` URL is 403.

Result: pass, 2026-12-23, except the browser part of AC-8.25 (see below). `<public>` = 50.

| Step | Sync summary (`Processed photos`, `Added`, `Removed`) | `downloads/` objects |
| --- | --- | --- |
| 1. first sync (dry run: would add 50) | 50, 50, 0 | 50 |
| 4. 30 turned off in the admin tool, saved, `sync --yes` | 30, 0, 30 | 20 |
| 7. the 30 turned on again (GPS prompt: 29 with GPS, confirmed), saved, `sync --yes` | 30, 30, 0 | 50 |

- After step 4 the 20 remaining keys equal the 20 downloadable photos (`diff` empty), and their
  last-modified times are still those of the first sync: the other copies were untouched.
- Step 4 poll of one revoked `<download-key>` (sync finished 21:36:53; the CDN had cached the copy at
  21:36:34, `cache-control: public, max-age=300`):

  ```
  21:36:53 200 ... 21:41:25 200 (every 30 s)
  21:41:56 403
  ```

  The cached copy expired at about 21:41:34, 4 min 41 s after the sync; the 30-second poll saw the
  403 at 5 min 03 s. The upper bound is the 300-second max-age, so a revoked copy stops within
  5 minutes of the sync by design.
- Step 6, a revoked photo: `$CDN/<download-key>` 403, `$CDN/<original-key>` 403.
- After step 7 the first revoked URL answers 200 again.
- AC-8.25 with `curl` on photo `2cf2aaa283e0f6c62df5029a63fac8fb`: the CDN copy's MD5 equals the
  source file's MD5 (both equal the photo id); headers `content-type: image/jpeg`,
  `content-disposition: attachment; filename="<original.name>"; filename*=UTF-8''<original.name>`.
  Still to do in a browser (Phase 6, with AC-6.7): click "Download original" and note that it saves
  directly under `original.name`.
- `data/.sync-state.json` (committed) holds the post-sync state; the photo files end unchanged.

### AC-6.6 direct S3 access gets 403

Run:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' "$S3/thumb/<id>.webp"
curl -sS -o /dev/null -w '%{http_code}\n' "$S3/<download-key>"      # while one download copy exists
curl -sS -o /dev/null -w '%{http_code}\n' "$S3/<original-key>"
aws s3api get-public-access-block --bucket <bucket> --profile <admin-profile>
aws s3control get-public-access-block --account-id <account-id> --profile <admin-profile>
```

Paste back: the three codes and both Block Public Access outputs.

Pass condition (AC-6.6): all three codes are 403, and all four Block Public Access flags are `true`
at bucket and account level.

Result: pass, 2026-12-23. The download copy row ran after the first sync of Phase 4.

```
$S3/thumb/<id>.webp            403   (also medium 403, large 403)
$S3/<download-key>             403   (download copy present, 200 through the CDN)
$S3/originals/2016/03/<id>.jpg 403
$CDN/  (root)                  403
$S3/?list-type=2  (listing)    403
bucket  BlockPublicAcls, IgnorePublicAcls, BlockPublicPolicy, RestrictPublicBuckets: true, true, true, true
account BlockPublicAcls, IgnorePublicAcls, BlockPublicPolicy, RestrictPublicBuckets: true, true, true, true
```

The bucket policy (`packages/cli/aws/bucket-policy.template.json`, filled in outside the repo) allows
`s3:GetObject` to `cloudfront.amazonaws.com` on `thumb/`, `medium/`, `large/` and `downloads/` only,
with `AWS:SourceArn` set to the gallery distribution.

### AC-6.7 no CORS errors, downloads start directly

Run: open the deployed site in desktop Chrome with DevTools Console open; browse the thumbnail wall,
open a photo page, click "Download original" on a downloadable photo.

Paste back: "Console: 0 CORS errors" (or the error lines), whether the download started without a
preview tab, and the screenshot file name and SHA-256 (kept outside the repo).

Pass condition (AC-6.7): no CORS error in the console; the click downloads the file directly.

Result:

### AC-10.1, AC-10.2 full upload in batches

Run: see [batch-50.md](batch-50.md) (first batch) and [full-upload.md](full-upload.md) (full folder
with one interruption and a rerun).

Pass conditions:

- AC-10.1: photos in the gallery = supported files in `<source>`; every unsupported file and failure is
  listed in the summary.
- AC-10.2: the upload ran in at least two batches; the rerun after the interruption finished the rest;
  the full run skipped the 50 batch photos as duplicates (adds 0 of them); a final rerun adds 0.

Result: **pass** (2026-12-23, details in [full-upload.md](full-upload.md)).

- AC-10.1: 2155 photos = 2228 supported files - 73 byte-identical copies (same MD5, 72 groups).
  The one unsupported file (a GIF) is listed by name; failures 0. Records, ledger done, `originals/`,
  `thumb/`, `medium/`, `large/` and `downloads/` all hold 2155.
- AC-10.2: three batches (the 50-photo batch, a run interrupted after 301, a rerun adding 1804). The
  rerun skipped the 50 batch photos and the 301 as duplicates (424 duplicates in all, with the 73
  copies). The final rerun added 0.

### AC-10.3 no tags count

Run: `npm run admin`, open the filter panel, turn on "no tags", read the result count. Then:

```sh
node -e 'const fs=require("fs");let n=0;for(const f of fs.readdirSync("data").filter(f=>/^photos-\d{4}\.json$/.test(f)))for(const p of JSON.parse(fs.readFileSync("data/"+f,"utf8")))if(p.tags.length===0)n++;console.log(n)'
```

Paste back: the admin count and the script's count.

Pass condition (AC-10.3): the two numbers are equal.

Result: **pass** (2026-12-24, `main` at the merge of PR #80, after the full upload).

- Admin: with "無標籤" (no tags) checked in the filter panel (checkbox state confirmed `checked`), the
  bulk select button reads "選取目前篩選結果全部（2155 張）".
- Script: `2155` (of 2155 records).
- No photo has been tagged yet, so the filter currently matches the whole library; it narrows as the
  owner organizes photos.

### AC-1.7 and AC-4.10 refresh-meta on the real library

Run on a clean working tree:

```sh
npm run upload -- <source> --refresh-meta
git diff --stat -- data/
git diff -U0 -- data/ | grep -E '^[+-] ' | grep -vE '"(focalLength|focalLength35|fNumber|exposureTime|iso|exposureBias|camera|lens)"' | head
```

Paste back: the summary (`Reprocessed`, `Skipped as not uploaded yet`), the diff stat, and the output of
the last command (expected empty).

Pass condition (AC-1.7, AC-4.10): the diff touches only keys inside `exif`; no `title`, `description`,
`tags`, `license`, `hidden`, `downloadable` or `geoOverride` changes. Note: every photo is uploaded in
W5 by code that already writes the six shooting fields, so no "photo uploaded before W4" exists; an
empty diff is the expected result and also passes.

Result: **pass** (2026-12-23, `upload-run.mjs <source> --refresh-meta`, 0.3 min, on `main` at the
merge of PR #80).

```
Skipped as unsupported:
  <source>/img_2299-animation_28506059893_o_54242520688_o.gif (GIF is not supported)
Summary:
  Updated: 2155
  Skipped as not uploaded yet: 0
  Skipped as duplicates: 73
  Skipped as unsupported: 1
  Failed: 0
```

`git diff --stat -- data/`: empty (no file changed), so the filter command prints nothing. All 2155
photos were read again and every record already matched, as expected for a library uploaded entirely
by W5 code. The 73 duplicates are the byte-identical copies of the full upload.

## manual

### AC-7.2 admin scrolling at 50 fps

Run: `npm run admin` with the full library (about 2000 photos; the 5000-photo DOM bound is covered by
the automated test); in desktop Chrome DevTools Performance, record 10 seconds of continuous scrolling.
In the Console: `document.querySelectorAll('[data-testid="thumb"]').length` at the top, middle and end.

Paste back: the three counts, the frame rate read from the recording, the Chrome version.

Pass condition (AC-7.2): at most 200 thumbs each time; 50 fps or more.

Result:

### AC-8.6 browsers and devices

Run on iOS Safari, Android Chrome, desktop Chrome, Safari, Firefox and Edge: open the wall, apply a
tag filter, open a photo from the wall, open a photo link directly, switch language, switch theme.
Use remote debugging (Safari Web Inspector, `chrome://inspect`) for the phone consoles.

Paste back: one row per browser (browser, version, device, each action OK or not, console errors).

| Browser | Version | Device | Wall | Tag filter | Photo from wall | Direct link | Language | Theme | Console errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iOS Safari | | | | | | | | | |
| Android Chrome | | | | | | | | | |
| Chrome | | | | | | | | | |
| Safari | | | | | | | | | |
| Firefox | | | | | | | | | |
| Edge | | | | | | | | | |

Pass condition (AC-8.6): every action works in every row, with no console errors.

Result:

### AC-8.12 messaging app previews

Run: paste `<site-url><base>photo/<id>/` into at least two messaging apps (for example LINE, Messenger,
Slack, Telegram). Also check `curl -sS <site-url><base>photo/<id>/ | grep -E 'og:(title|image)'`.

Paste back: the `og:` lines (CDN domain redacted), the apps tried and whether image and title showed;
screenshots by file name and SHA-256 only.

Pass condition (AC-8.12): each app shows the photo's image and title.

Result:

### Share preview pages on GitHub Pages

Run:

```sh
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "<site-url><base>photo/<id>"
curl -sS -o /dev/null -w '%{http_code}\n' "<site-url><base>photo/<id>/"
```

Then open `<site-url><base>photo/<id>` in a browser and use the copy link button; open the copied URL
in a new private window.

Paste back: both lines, and whether the copied URL opened the same photo.

Pass condition: `/photo/<id>` redirects (301) to `/photo/<id>/`, which answers 200 and renders the
photo page; the copied link works.

Result: **pass** (2026-12-24, photo `8d7eedecec7d8ce94b5ce1f35092b062`).

```
301 <site-url><base>photo/8d7eedecec7d8ce94b5ce1f35092b062/
200
```

- The page's `og:` tags: `og:title` `2024-08-14` (the photo has no title, so the date is used).
  `og:image` `https://<distribution-domain>/large/8d7eedecec7d8ce94b5ce1f35092b062.webp`, 2048 x 1421,
  which answers 200 `image/webp`. `twitter:card` is `summary_large_image`.
- The copy link button showed "已複製" and copied `<site-url><base>photo/8d7eedecec7d8ce94b5ce1f35092b062`.
  Opened in a new tab of a separate browser profile (not a private window), the copied URL redirected to the trailing-slash URL and
  showed the same photo. Its `large/` image loaded, and so did its shooting values (1/105 s).

### AC-9.1 deployed within 10 minutes

Run: after a merge to `main`, `gh run list --workflow deploy.yml --limit 1` and
`gh run view <run-id> --json createdAt,updatedAt,conclusion`; reload the site and confirm the change.

Paste back: created and finished times, conclusion, what changed on the site.

Pass condition (AC-9.1): the site shows the change within 10 minutes of the push.

Result: pass, 2026-12-23 (first deploy, merge of PR #76: the 50-photo batch).

```
merged     2026-12-23T13:31:37Z
Deploy run created 2026-12-23T13:31:40Z, finished 2026-12-23T13:32:27Z, conclusion success
  build  13:31:47Z to 13:32:07Z  success
  deploy 13:32:16Z to 13:32:26Z  success
```

About 50 seconds from merge to live. Before, the Pages URL had no site (every earlier Deploy run
failed at "Validate data"); after, the home page shows the batch thumbnails, all loaded from
`<distribution-domain>` with none broken. A photo page opened by its deep link
(`/cycheng-at-work/photo/<id>/`) shows the photo, its EXIF and license block and the Giscus comment
box; `og:image` points at the `large/` copy on `<distribution-domain>`.

### AC-9.2 a failed build keeps the live version

The deploy workflow runs only on pushes to `main`, and CI does not run data validation or the site
build, so the drill needs a merged change that breaks the deploy. Suggested: a PR that changes one
`title` in `data/photos-<year>.json` to a number (CI stays green, `scripts/validate-data.mjs` fails),
merge it, watch the deploy fail, check the live site, then merge the revert PR.

Paste back: the failed run's id, the failing step and its error line, the live site's state during the
failure, and the revert run's result.

Pass condition (AC-9.2): the failed run stops before `deploy`, and the live site keeps the previous
version.

Result: **pass** (2026-12-23, UTC).

- Before: the live site came from Deploy run `51376629739` (`b1fea16`, PR #81). It served
  `assets/index-C_ExkxHF.js` with `last-modified: 16:04:36 GMT`.
- Break: PR #82 set the first `title` in `data/photos-2014.json` to `12345`. Its CI was green, and it
  was merged at 16:09:45 (`4c9d9a6`).
- Failed run `51377876166`: job `build` failed at step "Validate data", and job `deploy` was skipped.
  Error lines (runner path shortened):
  ```
  data validation failed: Invalid data/photos-2014.json:
    - [0].title: Invalid input: expected string, received number
  ```
- Live site during the failure (16:10:22): still `index-C_ExkxHF.js` with
  `last-modified: 16:04:36 GMT`. The home page showed 31 images and 0 broken, and the broken photo's
  page returned 200.
- Revert: PR #83 was merged at 16:13:13 (`525fbdc`). Run `51378626341` succeeded (`build` and
  `deploy` both pass), and the live site shows `last-modified: 16:14:01 GMT`.

### AC-11.1 Giscus comment and reaction

Run: open a photo page on the deployed site, sign in with GitHub inside the comment area, post one
comment and one reaction; check that a discussion titled with the photo id appeared in the chosen
category.

Paste back: photo id, discussion number, "comment OK", "reaction OK".

Pass condition (AC-11.1): Giscus loads, and after sign-in a comment and a reaction work.

Result:

### AC-11.8 delete and lock on GitHub

Run: delete the test comment on GitHub, reload the photo page; lock the discussion on GitHub, reload.

Paste back: what the comment area showed after each reload.

Pass condition (AC-11.8): the deleted comment is gone; the locked discussion is read-only with no
new comment possible.

Result:

### English layout, colors and themes

Run: view the site and the admin tool side by side in English and Traditional Chinese, light and dark
themes, at phone and desktop widths.

Paste back: the views checked and any layout break found (screenshots by file name and SHA-256).

Pass condition: no clipped or overlapping text in English; site and admin colors match in both themes.

Result:

## Overall

### Every deliverable under docs/verification/w5

Pass condition: every record file listed in [README.md](README.md#record-files) holds its result.

Result:

### Every item of Definition of Done C

Record: [dod-c.md](dod-c.md).

Result:

### npm run e2e on main

Run on `main`, on the owner's machine, with `CI` unset:

```sh
git switch main && git pull
env -u CI npm run e2e        # PW_CHANNEL=chromium if Google Chrome is not installed
```

Paste back: the Playwright summary line (passed, skipped, failed) and the line for
`e2e/site/perf.spec.ts`.

Pass condition: every spec passes, and `perf.spec.ts` ran (not skipped) and passed (AC-8.2).

Result: **pass** (2026-12-24, at `b1fea16`, the merge of PR #81 that is `main`, with `CI` unset,
Playwright 1.66.1).

```
✓ e2e/site/perf.spec.ts:9:1 › AC-8.2: p95 screen update over 20 filter changes on 5000 photos is under 200 ms (873ms)
AC-8.2 p95 filter update: 17.9 ms (5000 photos, 20 changes)
43 passed (11.6s)
```

No spec skipped or failed.

### Branch protection on main

Run: `gh api repos/<user>/<repo>/branches/main/protection --jq '{checks: .required_status_checks, force: .allow_force_pushes.enabled, admins: .enforce_admins.enabled}'`
and a screenshot of the settings page (outside the repo).

Paste back: the JSON output and the screenshot's file name and SHA-256.

Pass condition: required check `ci`, `strict: true` (up to date before merging), force pushes off,
direct pushes blocked.

Result: pass, 2026-12-23 (read with `gh api`; the settings page screenshot was not taken).

```json
{"checks":{"strict":true,"contexts":["ci"]},"prRequired":true,"force":false,"admins":true,"deletions":false}
```

A pull request is required (0 approvals) and `enforce_admins` is on, so direct pushes to `main` are
blocked for the owner as well.
