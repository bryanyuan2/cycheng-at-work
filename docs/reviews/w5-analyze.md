# Wave 5 pre-wave analysis

Scope: `docs/tasks/w5-verify.md` (the only Wave 5 task), the spec files it lists, plus the FR files that own its ACs (fr-01, fr-04, fr-06, fr-07, fr-08-site, fr-08-2, fr-09, fr-11, fr-14), `nfr.md`, `milestones.md`, `definition-of-done.md`, `open-questions.md`, `docs/plan.md`, `docs/tasks/HANDOFF.md`, and the root and workspace `package.json` files. `packages/shared/API.md` was not read: no Wave 5 item needs a `shared` export. `scripts/wave-analyze.mjs 5` output is not repeated.

## Blockers

1. **The restore drill has no tool or procedure.** `docs/tasks/w5-verify.md:28` and `:59` require a drill that restores originals from the local backup to S3 and compares MD5s. No task in the repo defines this. `fr-01-upload.md:7` (`npm run upload -- <folder>`) reads from a source folder, and `--force` (fr-01 line 9) reprocesses from that folder and reuses S3 paths. The ledger skip logic means a plain rerun may not re-upload missing S3 objects. Decision needed: either the owner runs the drill with a written manual procedure (for example `aws s3 cp` plus a per-file MD5 comparison, recorded in docs/), or a small CLI restore or verify command is added in a task before W5. A CLI change is outside this wave's scope and needs its own task.

2. **Owner decisions that the HANDOFF requires before W5 are not made.** `HANDOFF.md:10` and `open-questions.md:9-12`:
   - AWS Budgets threshold (Q19). It blocks AC-6.3 (`w5-verify.md:39`).
   - `creatorName` and `creatorUrl` (Q20). They are needed for the license area (fr-14 AC-14.9).
   - Default license `by-nc-sa`, to be confirmed before the first upload (fr-14 line 10; risks.md:14).
   - S3 storage class, Standard-IA or Glacier Instant Retrieval (fr-06 line 7). It must be set before the bucket is populated.
   - Giscus setup: Discussions enabled, the Giscus app installed, the category chosen, the seven repository variables set, and GitHub Pages source set to "GitHub Actions". AC-9.1, AC-11.1 and AC-11.8 cannot be run without these.

## Must fix before running the wave

3. **The write path for `data/` is not defined and conflicts with the editable scope.** `w5-verify.md:18` allows only `docs/`. The real upload, `--refresh-meta` (line 46) and sync all write `data/photos-*.json`, `ledger.jsonl` and `.sync-state.json`. CLAUDE.md rule 12 and HANDOFF lines 39-46 say everything reaches `main` through a green-CI PR. The task should say which branch and PR carry the data changes and what CI checks them.

4. **Definition of Done C and milestone M5 items are not covered by any deliverable or done criterion.**
   - "The non-functional requirements pass" (milestones.md:9). `nfr.md` items to verify: the 5000-record JSON size limit (line 6); filter under 200 ms (line 6); cost estimate and the owner-set alert (line 5); EXIF removed from resized images and GPS rounded to 3 decimals in the public data (line 9); browser matrix (line 10).
   - "Every P0 AC passes" (definition-of-done.md:26). Add a check against `ac-status.md`.
   - "50 photos sampled ... dates, places and shooting summaries match the originals' EXIF" (definition-of-done.md:28). This is a deliverable with no line in `w5-verify.md`, and it needs an independent EXIF reader (see Dependencies).
   - "Originals kept in two copies" (definition-of-done.md:29). Add evidence of the owner's local backup.
   - "No credentials in the repo or its history" (definition-of-done.md:30; AC-6.4 is owned by M1). Add a history scan such as `git log -p` with a secret pattern.
   - "The README describes the daily workflow, environment setup and restore steps" (definition-of-done.md:31). No task owns the root README; the grep of task files finds README only in package-level tasks. Add a deliverable or name the owner.
   - "English locale file has been reviewed" (definition-of-done.md:32; open-questions.md:3).
   - "Every open question is resolved" (definition-of-done.md:32). Q9, Q14, Q19 and Q20 are still open (open-questions.md:7-10).
   - Comment and like export through the GitHub API (nfr.md:8; fr-11 line 19). It is on the backup list, so either add it to the checklist or state that it is deferred and why.
   - P1 items done or scheduled (definition-of-done.md:26). FR-8.2, FR-9 and FR-11 are P1. List their status in the record.

5. **The `npm run e2e` criterion lets a skipped spec pass.** `w5-verify.md:61` requires `npm run e2e` to pass. `w3-site.md:78` says `e2e/site/perf.spec.ts` is skipped in CI, and `w3.1-ui.md:80` says the owner-machine perf spec is skipped. AC-8.2 (filter p95 under 200 ms) is only checked if that spec is enabled and run. Add an explicit step to run it. Also state `PW_CHANNEL` (`w3-site.md:134`): the config uses installed Google Chrome by default, so `npx playwright install chromium` alone does not match the config.

6. **The task's "Files to read" omits files that own its ACs.** `w5-verify.md:9-14` lists only CLAUDE.md, fr-10, definition-of-done and milestones. Add `data-model.md` (CLAUDE.md requires it before any work), `fr-01` (AC-1.7), `fr-04` (AC-4.10), `fr-06` (AC-6.x), `fr-07` (AC-7.2), `fr-08-site` (AC-8.6, 8.9, 8.11, 8.12), `fr-08-2` (AC-8.25 to 8.27), `fr-09` (AC-9.1, 9.2), `fr-11` (AC-11.1, 11.8), `fr-14` (license) and `nfr.md`.

7. **Some ACs are misclassified or cite the wrong source.**
   - AC-10.2 and AC-10.3 are listed under "real-aws" (`w5-verify.md:45`). AC-10.3 is an admin UI check (`fr-10:16`); it is manual, not real AWS.
   - The `--refresh-meta` check (`w5-verify.md:46`) cites AC-4.10. The refresh rule ("changes no manually edited field") is AC-1.7 (`fr-01:22`), and AC-4.10 (`fr-04:38`) is about value omission. Cite both.

8. **Records and screenshots can leak private data.** The deliverables (`w5-verify.md:24-29`) live in `docs/`, which is public. The source folder path must stay out of the repo (memory: photo-source-folder), and NFR line 9 forbids precise home coordinates. The filled IAM policy (`w5-verify.md:40`) must not be committed. Proposed rule: the record stores command output with paths and coordinates redacted, and screenshots of real photos stay outside the repo, with their checksums listed in the record.

## Should fix

9. **Ambiguous or unmeasurable ACs.** Suggested rewording:
   - **AC-6.5** (`fr-06:24`): "within 5 minutes", measured from when? Write: "from the end of the sync run, polling `curl -I` every 30 s; the first 403 or 404 must come within 300 s."
   - **AC-6.7** (`fr-06:26`): add "no console message containing `CORS` on the thumbnail wall and a photo page in Chrome, Safari and Android Chrome."
   - **AC-7.2** (`fr-07:23`): "5000 photos" is not the real library (about 2000). Use a generated 5000-record set, with the DevTools trace of a 10 s continuous scroll recording an average of 50 fps or more.
   - **AC-8.6** (`fr-08-site:27`): "no console errors" needs a list: zero error-level messages during the five listed actions. Name the iOS Safari and Android Chrome versions tested.
   - **AC-8.12** (`fr-08-site:34`, P1): "shows a preview" is manual, but messaging crawlers do not run JavaScript. The GitHub Pages 404 redirect (`w5-verify.md:53`) gives crawlers the 404 page, which has no Open Graph tags. Check with `curl -s` that `/photo/<id>/` carries `og:title` and an absolute `og:image`. Record whether this is in scope before running it; Q9 is still open.
   - **AC-9.1** (`fr-09:13`): measure from push time to the Pages deployment time in the Actions run.
   - **AC-9.2** (`fr-09:14`): do not test on `main`. Use a PR branch with a failing data check, and confirm the live site is unchanged afterwards.
   - **AC-10.1** (`fr-10:14`): define "supported files" (fr-02) and "in the gallery" (records in `data/photos-*.json`, hidden ones included). The summary must satisfy: total files = added + duplicates + unsupported + failed.
   - **AC-10.3** (`fr-10:16`): "every photo still to be organized" becomes "the 'no tags' count equals the number of records with empty `tags`."
   - **AC-4.10 check** (`w5-verify.md:46`): "git diff shows only exif fields" becomes "`git diff -- data/` changes only the six EXIF keys in any record."
   - **AC-8.25** (`fr-08-2:22`): name where the original file name comes from (the ledger or photo record field that stores it; the field name is not confirmed in the spec read for this report).
   - **Visual color comparison** and **English layout** (`w5-verify.md:54`): no AC id. Give a checklist id, and compare against `packages/ui/src/styles/tokens.css`.
   - **Share preview and copy link** (`w5-verify.md:53`): no AC id. Map to AC-8.9 and AC-8.11.
   - **Restore drill** (`w5-verify.md:28`): define the MD5 comparison: every restored object's MD5 equals the ledger MD5.

10. **Test batch selection is undefined.** The 50-photo batch (`w5-verify.md:26`) should cover every supported format in fr-02 (JPEG, PNG, WebP, TIFF, HEIC), one photo with no EXIF, one with a GPS tag, and one smaller than 2048 px. Otherwise the batch does not test the upload path that matters.

11. **Interruption on real AWS.** AC-10.2 (`fr-10:15`) is proven only with mocks in M1. Decide whether to interrupt the real full upload once, or state that the mock drill stands.

## Questions for the owner

- **Q9:** Is AC-8.12 (share previews) in launch scope? If yes, the static per-photo HTML (plan.md:72) must be built and verified before W5, since the GitHub Pages 404 redirect alone will not produce previews.
- **Q14:** Confirm default downloads are off. AC-8.27 (`fr-08-2:24`) assumes this.
- **Q19:** Budgets threshold and the notification address.
- **Q20:** Author name and optional link.
- Is the root README (daily workflow, setup, restore) owned by a task? If not, who writes it?
- Should the comment and like export (nfr.md:8) be a launch requirement?
- Where does the owner's local backup live, and how is it checked?
- Do the real upload and sync run on a branch and merge by PR (Must fix 3), or are they run from a local checkout and committed after the fact?

## Dependencies to install

- **No new npm package is required** for Wave 5. The root `package.json` already has `@playwright/test` and the `e2e` script. `packages/cli/package.json` has `@aws-sdk/client-s3`, `heic-convert`, `sharp` and `aws-sdk-client-mock`.
- **External, not npm:**
  - Playwright Chromium (`npx playwright install chromium`) if the Chrome channel is not used; see Must fix 5.
  - AWS CLI, for the bucket checks, the restore drill and the Budgets setup (if the owner does them from the shell).
  - `exiftool`, for the EXIF comparison of 50 sampled photos (definition-of-done.md:28) and the AC-2.5 check (`fr-02:26`). `exiftool-vendored` is named in `00-overview.md:45` but is not in any workspace `package.json`. If the comparison is scripted, add it as `exiftool-vendored -> packages/cli` (devDependency). That needs the owner's choice (Question list).
  - `gh`, signed in, for branch protection checks and the Giscus setup.

## Resolution (owner decisions, 2026-12-22)

- Blocker 1: the restore drill is a written manual procedure in `w5-verify.md` (scratch prefix, MD5 of the downloaded copy against the ledger, prefix deleted). No new CLI task.
- Blocker 2: Budgets USD 5 a month; `creatorName` `bryanyuan2`, `creatorUrl` `https://bryanyuan2.github.io`; default license `by-nc-sa` confirmed; originals in Glacier Instant Retrieval. Written into `open-questions.md`, `fr-06`, `fr-14`, `nfr.md` and `HANDOFF.md`. The code still uploads originals as `STANDARD_IA` (`packages/cli/src/upload/store.ts`); that constant changes in its own fix PR before W5. Giscus and Pages setup stays an owner step before running W5.
- Must fix 3: `w5-verify` may edit `data/` (through the CLI and admin tool, plus `data/config.json`) and the root `README.md`; the runs happen on `task/w5-verify` and reach `main` by PR.
- Must fix 4 to 6 and 8: added to `w5-verify.md` (deliverables under `docs/verification/w5/`, perf spec step with `PW_CHANNEL`, full "Files to read", privacy rule for records).
- Must fix 7: the `--refresh-meta` check cites AC-1.7 and AC-4.10. AC-10.3 stays real-aws: it needs the real full upload, and the verification kind is set in `scripts/gen-ac-status.mjs`.
- Still open: Q9 (share link previews) and Q14 (original downloads off by default); `wave-analyze` now warns on both because `w5-verify` reads FR-8 and FR-8.2.
