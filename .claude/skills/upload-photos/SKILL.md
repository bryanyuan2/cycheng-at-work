---
name: upload-photos
description: Upload a batch of new photos to the gallery (real S3 and CloudFront) and publish them - inventory, dry run, upload, sync of download copies, checks, then a data PR. Use when the owner asks to upload, add or publish photos from a folder (the monthly batch, a re-run after a failure, or the full library), or to check the bucket and CDN state after one.
---

# /upload-photos

The whole batch runs through `scripts/photos/` so the output stays short and redacted. Do not read
the spec, the data files or the full logs; the scripts print what is needed.

## 1. Preflight

1. `aws sts get-caller-identity --query Arn --output text` (the profile comes from `.env`, which the
   scripts load; in a plain shell `export AWS_PROFILE=<cli-profile>` first). An expired-token error:
   ask the owner to run `aws sso login --profile <cli-profile>` and wait. Never handle the password
   or the approval page yourself.
2. A clean tree on a data branch from the fresh `main`:
   `git fetch -q && git switch -c data/upload-<YYYY-MM-DD> origin/main` (a verification run, such as
   W5, uses its own branch instead). Stop if `git status --short -- data/` is not empty.
3. The folder is the owner's; never copy photos into the repo and never write its absolute path into
   a repo file, commit message or PR (the scripts print it as `<source>`).

## 2. Preview, then run

```sh
node scripts/photos/batch.mjs <folder> --dry-run          # inventory + upload dry run, writes nothing
node scripts/photos/batch.mjs <folder> [--tags a,b]       # upload, sync, state, CDN and EXIF checks
```

- Show the owner the dry run's counts (new, duplicates, unsupported, byte-identical copies) before
  the real run when the batch is unusual: much larger than usual, many unsupported files, or not
  the folder they named.
- Run the real batch with Bash `run_in_background` when it has more than about 100 new photos (1 to 3 s
  per photo) and wait for the completion notification; do not poll. Progress lines come every 100.
- The sync step never deletes (no `--yes`). If it reports deletes not confirmed, something else is
  pending (hidden, deleted or download changes from the admin tool): tell the owner what and ask
  before `npm run sync -- --yes`. Photos deleted in the admin tool need no question: follow
  "Deleting photos" in `README.md` (S3 files and local source files).
- Failures: rerun `node scripts/photos/upload-run.mjs <folder> --retry-failed`, then
  `node scripts/photos/state.mjs --s3`. A file that fails twice: report its name and reason.

Single steps, when only one is needed:

| Need | Command |
| --- | --- |
| What a folder holds (counts, EXIF classes, MD5 duplicates, already uploaded) | `node scripts/photos/inventory.mjs <folder> --exif --md5 [--list]` |
| Upload only (log in `.cache/upload-logs/`) | `node scripts/photos/upload-run.mjs <folder> [--dry-run] [--retry-failed] [--refresh-meta] [--tags a,b] [--interrupt-after N]` |
| Records, ledger, sync snapshot and S3 agree | `node scripts/photos/state.mjs --s3` |
| CDN and bucket access, cache headers, no EXIF in resized images, download copy | `node scripts/photos/cdn-check.mjs [--id <id> \| --since <ISO time>]` |
| EXIF of records against the originals | `node scripts/photos/exif-check.mjs <folder> [--sample N] [--since <ISO time>]` |

## 3. Organize (owner's choice)

Tags, titles, places, hidden and download settings are the owner's call: offer `npm run admin` (the
「未歸檔」 / "Unfiled" filter finds the new photos) and leave it to them unless they ask you to edit. If you drive
the admin tool, start it with `npm run admin -- --no-open` in the background, use the browser pane,
and stop it afterwards. A GPS privacy prompt ("N photos have GPS") is the owner's decision: stop and
ask. After hidden, delete or download changes, run `npm run sync -- --dry-run` and show the result.

## 4. Publish

1. `node scripts/validate-data.mjs`, then commit `data/` only:
   `data(upload): <N> photos from <month or event>` with the batch summary in the body.
2. Push (the pre-push hook runs `npm run verify`), open the PR with the batch result (the `### Result`
   block and the counts), run `/demo-restart`.
3. Merge only after a green `ci` and the owner's go-ahead. Then check the Deploy run
   (`gh run list --branch main --workflow Deploy --limit 1`) and open the site's newest photo.

## Never

- Commit `.env`, `.cache/` or anything from the photo folder; paste unredacted output into a PR.
- Use `--force`, `--regen-thumbs` or `sync --yes` without the owner asking for that change
  (a photo deleted in the admin tool counts as asked: `README.md`, "Deleting photos").
- Merge with a red or pending CI.
