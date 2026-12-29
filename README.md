# Photo gallery

A self-hosted photo gallery that replaces Flickr. Originals and resized images live in a private AWS S3
bucket served through CloudFront; the public site is a static React app on GitHub Pages; all gallery
data is JSON in this repository (`data/`), with no database.

- Spec: `docs/spec/README.md` · plan: `docs/plan.md` · tasks: `docs/tasks/README.md`
- Launch verification runbook and records: `docs/verification/w5/README.md`

Items marked **(to be confirmed by the real run)** come from the code and templates but have not yet
been exercised against real AWS and GitHub; the W5 run confirms or corrects them.

## Repository layout

| Path | What it is |
| --- | --- |
| `packages/shared` | Types, zod schemas and helpers shared by every app (`packages/shared/API.md`) |
| `packages/cli` | `upload`, `sync` and `sync-downloads` commands; AWS templates in `packages/cli/aws/` |
| `packages/admin` | Offline admin tool (local API on 127.0.0.1 plus React UI) |
| `packages/site` | Public site (Vite, React); build settings in `packages/site/README.md` |
| `packages/ui` | UI components shared by the site and the admin tool |
| `locales` | `zh-TW.json` and `en.json`, every user-visible string |
| `data` | Gallery data, committed: `photos-YYYY.json`, `index.json`, `config.json`, `aliases.json`, `ledger.jsonl`, `.sync-state.json` |
| `e2e` | Playwright specs (run locally, not in CI) |

Never committed (git-ignored): `.env`, `.cache/` (local thumbnails and demo data), `data/.backup/`
(admin tool backups), `*.pem`.

## Environment setup

### Local machine

1. Node.js LTS, then `npm ci` at the repo root. Its `prepare` step enables the git hooks in
   `.githooks/` (the pre-push hook runs `npm run verify`).
2. AWS CLI v2 for setup and checks; `exiftool` for verification.
3. A signed-in `gh` CLI. Everything reaches `main` through a PR with a green `ci` check.

### AWS (once)

Templates with placeholders only are in `packages/cli/aws/` (see its `README.md`). Fill them in
outside the repo and never commit the filled-in files. The step-by-step order, with the exact commands,
is in `docs/verification/w5/README.md` (phase 1).

1. Block Public Access on at account level and on the bucket (`public-access-block.json`).
2. Create the bucket. Originals go to `originals/YYYY/MM/<md5>.<ext>`, private, storage class Glacier
   Instant Retrieval. Only `thumb/`, `medium/`, `large/` and `downloads/` are public, and only through
   CloudFront.
3. Create a CloudFront distribution with Origin Access Control on the bucket. Resized images carry
   `Cache-Control: public, max-age=31536000, immutable` and download copies
   `public, max-age=300`, written by the CLI; a cache policy that honours origin headers
   (`CachingOptimized`) keeps both. **(to be confirmed by the real run)**
4. Apply `bucket-policy.template.json` with the bucket name and the distribution ARN.
5. Create least-privilege CLI credentials with `iam-policy.template.json` (bucket name filled in). The
   policy includes `s3:ListBucket`, which sync needs to tell a missing key (404) from a denied one.
6. Create an AWS Budgets cost budget of USD 5 a month with an email alert.

### Local `.env`

Create `.env` at the repo root (git-ignored). The CLI loads it on start; the admin tool reads
`VITE_CDN_BASE_URL` from it for thumbnails missing from `.cache/thumbs/`.

```sh
GALLERY_S3_BUCKET=<bucket>
AWS_REGION=<region>
AWS_PROFILE=<cli-profile>          # or AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
VITE_CDN_BASE_URL=https://<distribution-domain>
```

Credentials come only from environment variables or an AWS profile, never from a file in the repo.

### Back up the local settings

`.env` and the AWS CLI files (`~/.aws/config`, `~/.aws/credentials`, where the keys behind
`AWS_PROFILE` live) are not in git. `scripts/backup-env.sh` packs them into one encrypted archive
(AES-256, PBKDF2; openssl asks for the passphrase, or reads `BACKUP_ENV_PASSPHRASE`):

```sh
npm run backup-env -- backup <out-dir>               # <out-dir>/gallery-env-<timestamp>.tar.gz.enc
npm run backup-env -- list <backup-file>             # repo/.env, aws/config, aws/credentials
npm run backup-env -- restore <backup-file> <dir>    # decrypts into a new or empty <dir>
```

`<out-dir>` must be outside the repository (an external drive, a synced folder). Restore never
overwrites anything: copy `repo/.env` to the repo root and `aws/*` to `~/.aws/` yourself. Keep the
passphrase in a password manager, apart from the archive.

### GitHub (once)

1. Public repository; Settings, Pages, source "GitHub Actions".
2. Enable Discussions, choose the comment category, install the Giscus GitHub App, and read the repo id
   and category id on https://giscus.app.
3. Repository variables (Settings, Secrets and variables, Actions, Variables), used by
   `.github/workflows/deploy.yml` at build time:

   | Variable | Example |
   | --- | --- |
   | `VITE_BASE_PATH` | `/<repo>/`, or `/` for a `<user>.github.io` repository |
   | `VITE_CDN_BASE_URL` | `https://<distribution-domain>` (needs the CloudFront distribution first) |
   | `VITE_SITE_URL` | `https://<user>.github.io` (origin only, no trailing slash) |
   | `VITE_GISCUS_REPO`, `VITE_GISCUS_REPO_ID`, `VITE_GISCUS_CATEGORY`, `VITE_GISCUS_CATEGORY_ID` | from giscus.app |
   | `VITE_COUNTER_URL` | address of the counter service, no trailing slash (optional; without it the photo page shows no view count) |

4. Branch protection on `main`: required check `ci`, branch up to date before merging, no direct or
   force pushes.

### Gallery settings (`data/config.json`)

Write it by hand before the first upload:

```json
{
  "defaultLicense": "by-nc-sa",
  "creatorName": "bryanyuan2",
  "creatorUrl": "https://bryanyuan2.github.io"
}
```

The common tags (常用標籤 / Common tags) live in `data/common-tags.json`, a JSON array of normalized
tags; the admin tool adds and removes them and writes the file on save. A missing file means no common
tags.

Optional: `featuredTags` (tag bar order) and `featuredLimit` (default 8). `data/index.json` is derived
from the photos and this file, and the site build fails when the two disagree, so after editing
`config.json` by hand, run an upload (any run that is not a dry run rewrites `index.json`, even when it
adds nothing) or save a change in the admin tool to recompute `index.json`.
**(to be confirmed by the real run)**

## Daily workflow

1. **Copy new photos** into a local folder (`<folder>`; it can be the whole source folder, already
   uploaded files are skipped by MD5).
2. **Preview** what would happen: `npm run upload -- <folder> --dry-run`.
3. **Upload**: `npm run upload -- <folder>` (optional `--tags <tag,...>` for the new photos). It
   uploads originals and resized images, writes `data/photos-YYYY.json`, `data/index.json` and
   `data/ledger.jsonl`, and prints a summary: added, skipped as duplicates, skipped as unsupported,
   failed. It can be interrupted and rerun safely. Rerun failures with `--retry-failed`.
4. **Organize** in the admin tool: `npm run admin` (opens the browser). Use the 「未歸檔」 / "Unfiled"
   filter for new photos (a photo is filed once it has a tag); edit titles, tags, dates, places, licenses, hidden and "original download"; save
   (`Ctrl+S`). Saving writes the JSON atomically and keeps backups in `data/.backup/`. Deleting a photo
   only marks it ignored; S3 is untouched until sync (see [Deleting photos](#deleting-photos)).
5. **Sync to S3** after every upload (new photos are downloadable by default, so their download copies
   are created here) and whenever downloads, hidden state or deletions changed:
   `npm run sync -- --dry-run`, then `npm run sync` (deletes are confirmed with y/N per batch; `--yes`
   skips the prompt). `npm run sync-downloads` only adds and removes download copies. Title, tag,
   license and place changes need no sync.
6. **Publish**: commit `data/` on a branch, open a PR, merge after CI is green. The deploy workflow
   validates `data/`, builds the site and publishes it to GitHub Pages (within about 10 minutes).

### Deleting photos

A photo deleted in the admin tool is deleted everywhere (owner decision 2026-12-29). Deleting it and
saving is the confirmation; whoever runs these steps, a person or an agent, does not ask again.

1. **List** the photos to delete: the MD5s whose latest entry in `data/ledger.jsonl` has the status
   `ignored`. A hidden photo is not deleted, in S3 or locally.
2. **S3**: run `npm run sync -- --dry-run` and check that every key under "Would remove" belongs to one
   of those photos, then `npm run sync -- --yes`. If the list holds anything else (for example the
   download copy of a photo that was hidden or made not downloadable), ask the owner first.
   `node scripts/photos/state.mjs --s3` must then show only PASS.
3. **Local source files**: find them in the owner's photo folder by MD5, never by file name alone, and
   move them to the Trash, so a mistake can still be undone. Report a photo whose file is not found.
4. **Publish** `data/`, including `data/.sync-state.json`. The ledger keeps the `ignored` entry, so the
   photo is not uploaded again.

CloudFront can serve a cached image for a while after the S3 file is gone. To remove it at once, create
an invalidation in the CloudFront console.

### One command per batch

`node scripts/photos/batch.mjs <folder> --dry-run` shows what steps 1 and 2 would do: files per type,
how many have GPS or no date, byte-identical copies, how many are new, and the upload dry run.
Without `--dry-run` it also runs steps 3 and 5 and then checks the result: records, ledger, sync
snapshot and S3 agree, one new photo is served correctly by CloudFront (and blocked on direct S3),
and the new photos' EXIF matches `exiftool`. It never deletes in S3, and it leaves steps 4 and 6 to
you. Output is short and redacts the folder path, bucket and CDN domain; the full upload log is in
`.cache/upload-logs/`. Every step is also a script of its own in `scripts/photos/` (`inventory`,
`upload-run`, `state`, `cdn-check`, `exif-check`), each documented at the top of its file. With
Claude Code, `/upload-photos` runs the whole batch, including the data PR.

Other upload options: `--force` (reprocess files, same S3 paths), `--regen-thumbs [--ids <id,...>]`
(only regenerate resized images), `--refresh-meta [--ids <id,...>]` (only reread EXIF into read-only
fields; manual edits are kept). Any invalid argument, for example `npm run upload -- --help`, prints
the usage text with every option.

## Development commands

| Command | What it does |
| --- | --- |
| `npm test` | Every unit and component test (Vitest) |
| `npm run typecheck`, `npm run lint` | TypeScript and ESLint |
| `npm run check:locales`, `npm run check:ac` | Locale key consistency, AC ownership |
| `npm run verify -- --task <task>` | All of the above as one table |
| `npm run e2e` | Playwright specs (Google Chrome, or `PW_CHANNEL=chromium`) |
| `npm run lighthouse` | Lighthouse audit against the budgets in `docs/performance.md` |
| `npm run dev`, `npm run build` | Site dev server and production build |
| `npm run demo`, `npm run demo:admin` | Site and admin tool on synthetic data with placeholder images |
| `npm run demo -- --from-admin` | Site demo on the admin demo's data: edits saved in `demo:admin` show after a reload (`npm run demo:admin -- --reset` restores the sample data) |

## Restore

Originals have two copies: the private S3 `originals/` prefix and the owner's local backup (kept
separate from the upload source folder). The JSON data and the ledger are in git. The ledger
(`data/ledger.jsonl`) records each original's MD5, file name, size and S3 key; a photo's
`original.key` in `data/photos-YYYY.json` is the authoritative S3 path.

### Restore drill (verify the backup)

Run with admin credentials (the CLI policy does not grant `restore-drill/`); details and the record
template are in `docs/verification/w5/restore-drill.md`.

1. Pick 10 photos from `data/ledger.jsonl` (at least one file over 8 MB); note their ids and MD5s.
2. `aws s3 cp <backup>/<file> s3://<bucket>/restore-drill/<file>` for each.
3. Download each copy to a temp directory and compute its MD5 with `md5 -q` or `md5sum` (never the S3
   ETag: multipart uploads have ETags that are not MD5s).
4. Every MD5 must equal the ledger MD5.
5. `aws s3 rm --recursive s3://<bucket>/restore-drill/` and check the prefix is empty.

### Restore lost or damaged objects in S3 (to be confirmed by the real run)

- **One original**: find its `original.key`, check `md5 -q <backup>/<file>` against the ledger, then
  `aws s3 cp <backup>/<file> s3://<bucket>/<original.key> --storage-class GLACIER_IR`.
- **Resized images**: `npm run upload -- <folder-with-the-originals> --regen-thumbs --ids <id,...>`
  regenerates and uploads `thumb/`, `medium/` and `large/` for those photos (all photos in the folder
  without `--ids`).
- **Download copies**: delete `data/.sync-state.json` locally and run `npm run sync -- --dry-run`; with
  no snapshot, sync compares `downloads/` with the JSON and recreates missing copies. Then run
  `npm run sync` and commit the new snapshot.
- **Whole bucket**: recreate the AWS setup above, restore every original to its `original.key` from the
  backup (as for one original), then regenerate resized images with `--regen-thumbs` over the backup
  folder, then recreate download copies as above. `npm run upload -- <backup>` alone adds nothing,
  because the ledger already marks every file done.

### Restore local data

- `data/` and the ledger: from git (`git checkout -- data/` or a fresh clone).
- A bad admin save: the previous versions are in `data/.backup/` (local only).
- `.cache/thumbs/`: local only; when missing, the admin tool loads thumbnails from the CDN
  (`VITE_CDN_BASE_URL` in `.env`), and `--regen-thumbs` refills it.
- Comments and reactions live in GitHub Discussions; export them through the GitHub API
  (`docs/verification/w5/comment-backup.md`).
