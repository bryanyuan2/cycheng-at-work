# Task list and execution rules

## Order

| Wave | Tasks | Parallel | Suggested model | Review model | Milestone |
|---|---|---|---|---|---|
| 0 | `w0-bootstrap` | No | medium | medium | Before M1 |
| 1 | `w1-shared` | No | strong | strong | M1 |
| 2 | `w2-cli`, `w2-ui-locales`, `w2-admin-core` | Yes, up to 3 | strong for cli and admin-core; medium or low for ui-locales | strong | M1, M2 |
| 3 | `w3-site`, `w3-admin-ui` | Yes, up to 2 | strong | medium | M2, M3 |
| 3.1 | `w3.1-ui`, `w3.1-exif-cli` | Yes, up to 2 | strong for ui; medium for exif-cli | strong | M3 |
| 4 | `w4-sync`, `w4-deploy-giscus-map` | Yes, up to 2 | strong for sync; medium for the rest | strong | M4 |
| 4.1 | `w4.1-shared`, `w4.1-ui`, `w4.1-cli` | Yes, up to 3 | strong for shared; medium for ui and cli | medium | M5 |
| 4.2 | `w4.2-site`, `w4.2-admin` | Yes, up to 2 | strong | strong | M5 |
| 4.3 | `w4.3-exif-table` | No | medium | medium | M5 |
| 4.4 | `w4.4-untitled-id` | No | low | low | M5 |
| 4.5 | `w4.5-photo-progressive` | No | medium | medium | M5 |
| 4.6 | `w4.6-year-row` | No | strong | medium | M5 |
| 4.7 | `w4.7-site-no-panel`, `w4.7-admin-year-row` (after 4.6 is merged) | Yes, up to 2 | medium | medium | M5 |
| 4.8 | `w4.8-photo-calendar` (after 4.7 is merged) | No | strong | medium | M5 |
| 4.9 | `w4.9-not-found` (after 4.8 and the d3 dependency PR are merged) | No | medium | medium | M5 |
| 4.91 | `w4.91-undated-file` (after 4.9 is merged; numbered 4.91 because 4.10 would read as 4.1) | No | strong | strong | M5 |
| 4.92 | `w4.92-filed-status` (after 4.91 is merged) | No | medium | medium | M5 |
| 4.93 | `w4.93-admin-redesign` (after 4.92 is merged) | No | strong | strong | M5 |
| 4.94 | `w4.94-home-filters` (after 4.93 is merged) | No | strong | strong | M5 |
| 4.95 | `w4.95-photo-page` (after 4.94 is merged) | No | strong | strong | M5 |
| 4.96 | `w4.96-phone` (after 4.95 is merged) | No | strong | strong | M5 |
| 4.97 | `w4.97-counter-service`, `w4.97-view-count` (after 4.95 is merged) | Yes, up to 2 | strong for the service; medium for the photo page | strong | M5 |
| 4.98 | `w4.98-stats` (after 4.97 is merged) | No | strong | strong | M5 |
| 5 | `w5-verify` | No | strong plus your own checks | your own review | M5 |

A follow-up wave inserted between two waves takes a one-step decimal number (for example 3.1 runs after 3 and before 4); its task files are named `w3.1-<name>.md` and declare `> Wave: 3.1`, and every wave script accepts it (`/wave-run 3.1`, `--wave 3.1`).

"Suggested model" (task-runner) and "Review model" (wave-reviewer) are relative choices among three tiers, strong, medium and low, mapped to whatever models are available at the time. Run `scripts/wave-check.mjs` before a review, so the review agent does only judgment work.

## Rules

1. At most 3 tasks run in parallel, each in its own git worktree and branch, with no overlapping directories.
2. A task reads only its listed FR files, `docs/spec/data-model.md`, `CLAUDE.md` and `docs/plan.md`.
3. A task is done when "every listed auto AC has a matching passing test" and CI is green on the task branch's PR (CI runs every unit and component test of every workspace, not just the task's own). manual and real-aws ACs belong to the manual checklist of `w5-verify`; a task automates only what can be automated (configuration checks) and writes no fake tests.
4. When the `shared` contract must change, stop and report so a person decides; never change it quietly inside another task.
5. Each wave ends with one review: check against the AC list and look for out-of-scope changes, then merge. Everything reaches `main` through a GitHub PR, which merges only when CI is green and the branch contains the latest `main`; never merge into `main` locally (flow in "CI gate" of `HANDOFF.md`).
6. Real AWS is used only in `w5-verify`; W1 to W4 always use mocks, and their ACs pass on mocks and configuration checks.
7. Checks that need you personally are never given to an agent: browsing on real iOS and Android devices, visual color comparison, actually running the full upload, the AWS Budgets notification test, and real GitHub Actions and GitHub sign-in flows. Full list in `w5-verify.md`.
8. Each AC has exactly one owner task per verification kind. For ACs split into a "data layer" half and a "UI" half (AC-7.4, 7.10), or into a site half and an admin half (AC-14.9), each of the two tasks owns only the half it names.
9. Locale files: each task adds strings only under the key prefixes its task file allows, in zh-TW and en at the same time. Two tasks in the same wave never share a prefix. Add keys with `node scripts/locale-key.mjs add`; on merge, the `locale-json` merge driver merges added keys in `locales/*.json`, and only a key changed on both sides needs a person.

Bug fixes do not use waves or task files: see `docs/bugfix.md`. Neither do small changes to the behavior of an existing feature (one or two packages, no `shared` or data format change): see `docs/featurechange.md` (`/feature-change`), whose triage table says when a change needs a follow-up wave instead.

## Verification kinds

| Tag | Meaning | Who |
|---|---|---|
| auto | Verifiable by automated tests (including mock S3 and configuration checks) | Task agent |
| manual | Needs real devices, real GitHub or human eyes | Owner, listed in `w5-verify.md` |
| real-aws | Needs real AWS (CloudFront, S3, Budgets) | Owner, listed in `w5-verify.md` |

## Task file format

Each task file starts with a title line and `> Wave: N · Suggested model: strong|medium|low`, followed by these sections, with exactly these headings (the scripts parse them):

- `## Goal`
- `## Files to read`: backticked paths; `scripts/task-context.mjs` prints them
- `## Editable directories`: backticked paths; `scripts/wave-check.mjs` checks the diff against them
- `## Do not modify`
- `## Deliverables`
- `## Done criteria`: the AC list; ranges are written `AC-1.1 to 1.7`; `scripts/check-ac-coverage.mjs` reads this section
- `## Out of scope`

At the end, the task's checklist and test results, ticked when the task is done.
