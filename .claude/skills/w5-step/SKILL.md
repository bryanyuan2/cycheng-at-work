---
name: w5-step
description: Run one step of the W5 verification runbook (docs/verification/w5/README.md) on the real AWS bucket, CloudFront and GitHub, with the scripts/w5 helpers so the output stays short and redacted. Use when the owner asks to run, continue or record a W5 phase or step (upload, sync, CDN checks, EXIF comparison, state check).
---

# /w5-step

W5 runs against real AWS (`docs/tasks/w5-verify.md`). Read only the runbook step you are on, its
record file, and this skill. Do not read the spec.

## Before any AWS step

1. `aws sts get-caller-identity --profile <cli-profile> --query Arn --output text` (profile from
   `.env`). An `expired` or `Token has expired` error: ask the owner to run
   `aws sso login --profile <cli-profile>` (or the admin profile) and wait; never handle the
   password or approval yourself. The CLI session lasts 12 h, the admin one less.
2. Data changes (`npm run upload`, `npm run sync`, the admin tool) happen on `task/w5-verify`.
   If it was merged, update it: `git fetch && git switch task/w5-verify && git merge --ff-only origin/main`.
   Changes to code, scripts or skills go on their own branch from `origin/main`, never on `task/w5-verify`.
3. Bucket policies, IAM, CloudFront, Budgets and GitHub settings are account changes: say what will
   change and ask before running them.

## Use the helper scripts, not one-off commands

Each prints a few lines or a markdown table, already redacted (`<source>`, `<bucket>`,
`<distribution-domain>`, `<account-id>`, `~`), so it can be pasted into the record as is.

| Need | Command |
| --- | --- |
| What a folder holds before an upload (counts, EXIF classes, MD5 duplicates, already uploaded) | `node scripts/w5/inventory.mjs <source> --exif --md5` (`--list` for unsupported and duplicate names) |
| Upload, dry run, retry, refresh-meta, with a planned interruption | `node scripts/w5/upload-run.mjs <source> [--dry-run] [--retry-failed] [--refresh-meta] [--interrupt-after N]` |
| Records, ledger, sync snapshot and S3 counts agree | `node scripts/w5/state.mjs --s3` |
| CDN and bucket access, cache headers, no EXIF in resized images, download copy | `node scripts/w5/cdn-check.mjs [--id <id>]` |
| EXIF comparison against the originals | `node scripts/w5/exif-compare.mjs <source> --sample 50 [--seed N]` |

Rules that keep the token use down:

- Run long jobs (a full upload is about 1 to 3 s per photo) with Bash `run_in_background`, then wait
  for the completion notification; do not poll the output file. `upload-run.mjs` prints a progress
  line every 100 photos and the summary at the end; the full log is in `.cache/w5/` (never read it
  whole: `grep` it).
- Never `cat` data files, the ledger or S3 listings; use `state.mjs`, or a `node -e` one-liner that
  prints counts only.
- `npm run sync` deletes only after `y` on a terminal; without one (from an agent) pass `--yes`, and
  only when the step deletes on purpose (the owner asked for that step).
- Admin tool steps (select, toggle, save): start `npm run admin -- --no-open` in the background and
  drive it in the browser pane with `find` plus clicks; stop it afterwards. A GPS privacy prompt
  ("N photos have GPS") is the owner's decision: stop and ask.

## Recording

- Fill the step's "Result:" in its record file with the script output and the date; keep "pass",
  "partial" or "fail" honest, and say what is left and why.
- Update the runbook "Status" paragraph.
- Before committing, check the diff has no bucket name, distribution domain, account id or home path:
  `git diff | grep -E '<bucket>|<domain>|<account-id>|/Users/'` with the real values substituted
  (expect no output).
- Commit on `task/w5-verify`; `npm run verify` runs in the pre-push hook. Open the PR (or push to the
  open one), then run `/demo-restart`. Merge only after a green `ci` and the owner's go-ahead.
