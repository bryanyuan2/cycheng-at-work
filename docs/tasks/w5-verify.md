# W5 verification and full upload

> Wave: 5 · Suggested model: strong (review) plus your own runs

## Goal

Run the 50-photo test batch, the full upload and the overall launch checks against real AWS. You run this step; the agent only reviews and organizes the records.

## Files to read

- `CLAUDE.md`
- `docs/spec/fr-10-initial-upload.md`
- `docs/spec/definition-of-done.md`
- `docs/spec/milestones.md`

## Editable directories

- `docs/` (verification records)

## Do not modify

- Code

## Deliverables

- Run record of the 50-photo test batch
- Summary check of the full upload (about 2000 photos)
- Record of the drill restoring originals from the local backup to S3 and comparing MD5s
- Item-by-item checklist for Definition of Done C

## Done criteria

You run the list below yourself; the agent only organizes the records. Every item needs its result (command output or screenshot).

**real-aws (needs real AWS)**

- AC-6.1: anonymous requests to `originals/` get 403
- AC-6.2: resized images are anonymously accessible, with immutable in the headers
- AC-6.3: AWS Budgets alert created and notification tested
- Before the first real sync: attach `packages/cli/aws/iam-policy.template.json` (bucket name filled in) to the CLI credentials; a sync run that checks a missing download key treats it as absent instead of failing with AccessDenied
- AC-6.5: `downloads/` holds only downloadable photos; revoked ones stop working within 5 minutes
- AC-6.6: direct S3 access, bypassing CloudFront, gets 403
- AC-6.7: no CORS errors on the deployed site; downloads start directly
- AC-8.25, 8.26, 8.27: downloaded file MD5 and name, 403 or 404, syncing and revoking 30 photos
- AC-10.1 to AC-10.3: full upload
- AC-4.10 on the real library: `npm run upload -- --refresh-meta` over photos uploaded before W4 fills the shooting fields; manual edits unchanged (git diff shows only `exif` fields)

**manual (real devices and real GitHub)**

- AC-7.2 (scrolling at 50 fps), AC-8.6 (iOS Safari, Android Chrome), AC-8.12 (messaging app previews)
- AC-9.1 (deployed within 10 minutes), AC-9.2 (a failed build does not overwrite the live version)
- AC-11.1, AC-11.8 (real GitHub sign-in and comments)
- Share preview pages on GitHub Pages: `/photo/<id>` redirects to `/photo/<id>/` and the photo page renders there; the copy link button still copies a working URL
- Visual check of the English layout, visual color comparison, and site and admin side by side in light and dark themes

**Overall**

- Run record of the real 50-photo test batch
- Record of the drill restoring originals from the local backup to S3 and comparing MD5s
- Every item of Definition of Done C
- `npm run e2e` passes on `main` (Playwright specs in `e2e/`, which CI does not run; needs `npx playwright install chromium` once)
- Branch protection on `main` still on: required check `ci`, branch must be up to date before merging, no direct pushes or force pushes (screenshot)

## Out of scope

- New feature development

## Checklist

- [ ] No changes outside "Editable directories"
