---
name: w5-step
description: Run one step of the W5 verification runbook (docs/verification/w5/README.md) and record it. Builds on /upload-photos for the upload, sync and checks, and adds the W5-only rules - the task/w5-verify branch, the public records and their redaction, account changes. Use when the owner asks to run, continue or record a W5 phase or step.
---

# /w5-step

Follow `/upload-photos` (`.claude/skills/upload-photos/SKILL.md`) for the preflight, the scripts in
`scripts/photos/` and the token rules. This skill adds only what is different in W5. Read only the
runbook step you are on and its record file; not the spec.

## Branch

- All W5 data changes and records go on `task/w5-verify`, not a `data/upload-*` branch. When its last
  PR was merged, update it first: `git fetch -q && git switch task/w5-verify && git merge --ff-only origin/main`.
- Changes to code, scripts or skills go on their own branch from `origin/main`.

## Steps that differ from a normal batch

| Runbook step | Command |
| --- | --- |
| 14 resized image checks | `node scripts/photos/cdn-check.mjs` |
| 16 download copies | `npm run sync`; for the "turn 30 off" part, the admin tool (see `/upload-photos` section 3), then `npm run sync -- --yes` (the deletes are the point of the step), then `node scripts/photos/state.mjs --s3` and `cdn-check.mjs --id <a revoked id>` |
| 17 full upload with one interruption | `node scripts/photos/inventory.mjs <source> --exif --md5`, then `upload-run.mjs <source> --interrupt-after <N>`, then `upload-run.mjs <source>` twice (the last must add 0), then `state.mjs --s3`; not `batch.mjs`, which cannot interrupt |
| 19 refresh-meta | `node scripts/photos/upload-run.mjs <source> --refresh-meta`, then `git diff --stat -- data/` |
| 23 EXIF comparison | `node scripts/photos/exif-check.mjs <source> --sample 50`; the site check of each row stays manual |

## Account changes

Bucket policy, IAM, CloudFront, Budgets and GitHub settings change the owner's accounts: say what
will change and ask before running anything that writes them (reads need no ask).

## Recording

- `docs/` is public. Paste the scripts' output as is (already redacted). Anything else gets
  `<source>`, `<bucket>`, `<distribution-domain>`, `<account-id>` by hand; no coordinates; no
  screenshots of real photos in the repo (file name and SHA-256 only).
- Fill the step's "Result:" with the date and an honest pass, partial or fail, saying what is left
  and why; update the runbook "Status" paragraph.
- Before committing, grep the diff for the real bucket name, distribution domain, account id and
  `/Users/` (expect no output).
- Commit on `task/w5-verify`, push, open or update the PR, run `/demo-restart`; merge only after a
  green `ci` and the owner's go-ahead.
