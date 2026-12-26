# CLAUDE.md

A self-hosted photo gallery that replaces Flickr. About 2000 photos, with 30 to 50 new ones a month. Originals and resized images live in AWS S3 (behind CloudFront). The static site is React, deployed to GitHub Pages. There is no database: all data is JSON in this repo.

## Where the spec and plan are

- Spec: `docs/spec/README.md` (one file per FR, with requirements and acceptance criteria, AC)
- Development plan: `docs/plan.md`
- Task list and execution rules: `docs/tasks/README.md`
- Performance standard (Lighthouse budgets and loading rules for the site): `docs/performance.md` (`/lighthouse`)
- Bug fixes: `docs/bugfix.md` (`/bug-fix`); a fix is not a wave and needs no task file
- Which path a change takes (wave, feature change or bug fix) and each path end to end: `docs/workflows.md`
- Feature changes (small changes to an existing feature's behavior): `docs/featurechange.md` (`/feature-change`); spec, ACs and code in one PR, no wave; its triage says when a follow-up wave is needed instead

Before any wave task, read only the FR files your task file lists, `docs/spec/data-model.md` and this file. Do not read the whole spec.

## Development rules (constitution)

1. TypeScript strict. The three apps (cli, admin, site) share the types and zod schemas of `shared`. The schema is the source of truth for data formats; no app defines its own.
2. There are three kinds of verification (see `docs/tasks/README.md`). An `auto` AC needs at least one automated test, and is done only when that test passes. `manual` ACs (real devices, real GitHub and so on) and `real-aws` ACs get no fake tests: automate only what can be automated (for example configuration checks) and list the rest in the manual checklist of w5-verify.
3. Every user-visible string lives in `locales/zh-TW.json` and `locales/en.json`; components must not hard-code text. A new string is added to both files in the same change, and the keys must match once the plural suffixes (`_one`, `_other`) are removed. Each task may add keys only under the prefixes its task file allows.
4. Credentials, AWS keys and absolute local paths never enter the repo. `.cache/`, `data/.backup/` and `.env` are always in `.gitignore`.
5. Every JSON write is atomic (write a temp file, then rename), with a fixed key order and array order so git diffs stay clean.
6. Originals are uploaded unchanged; `originals/` is always private. Only `thumb/`, `medium/`, `large/` and `downloads/` are public.
7. The admin tool's local API binds to 127.0.0.1 only and checks Host, Origin and a startup token.
8. Development and tests never use real AWS: S3 and CloudFront are always mocked. Acceptance for M1 to M4 rests on mocks and configuration checks. The real bucket is used only in M5 (w5-verify): the test batch, the real-environment checks and the full upload.
9. A task changes only the directories its task file lists. If the shared contract (`shared`) must change, stop and report; do not widen the scope yourself.
10. When adding or changing UI, also check that the English layout does not break. A change to what the site loads or shows first must also keep the budgets and loading rules of `docs/performance.md`.
11. Test naming: every `auto` AC has at least one test whose name starts with the AC id, for example `it("AC-3.2: skips files whose MD5 is already done", …)`. Test files are named `*.test.ts(x)` (unit and component) or `*.spec.ts` (Playwright, in `e2e/`). Checked with `node scripts/check-ac-coverage.mjs --task <task>` on a task branch and `--wave N` on `main`.
12. CI is the merge gate: everything reaches `main` through a PR, and a PR merges only when CI is green (type check, lint, every unit and component test of every workspace, locale key consistency, AC ownership check). Never merge into `main` locally and never push to `main` directly.

## Conventions

- Everything in the repo is written in English: every Markdown file (spec, plan, tasks, guides, reviews, READMEs, agent and skill definitions), code identifiers, code comments, commit messages, PR titles and PR descriptions. Any Markdown file you add or extend in the future must also be in English. The only Chinese text belongs in `locales/zh-TW.json` and in test data that needs it.
- npm workspaces for package management.
- After opening any PR, or pushing new commits to an open one, run `/demo-restart` without being asked, so the owner sees the change live. This holds for every PR (bug fixes, wave tasks, docs, CI, ad-hoc changes); the skill itself decides which demo server(s) to restart, possibly none. Run it in the checkout that has the PR's branch: the main checkout serves ports 80 (site) and 4080 (admin); a worktree serves its own demo on ports derived from its PR number (10000 + PR for the site, 20000 + PR for the admin). Never switch the main checkout's branch to show a PR. `node scripts/demo/list.mjs` lists the running demos; stop a worktree's demo when its PR is merged or closed. The session that opened the PR runs it; sub-agents do not.
- Right after opening a PR, enable auto-merge (`gh pr merge <n> --auto --merge`, so it merges once `ci` is green) unless the PR implements a feature (a wave task, new UI or behaviour) or fixes a bug (`/bug-fix`), including feature changes (`/feature-change`): the owner verifies those by hand and merges them. Docs, CI, tooling, refactors, config, data and status PRs all get auto-merge. When unsure which kind a PR is, leave auto-merge off.
- When a task is done, tick its done criteria at the end of its task file and list the test results there. No long separate summary.

## Commands

Merging to `main` requires a PR with a green CI (job name `ci`).

- `npm ci`: install dependencies; its `prepare` step also enables the versioned git hooks in `.githooks/` (`core.hooksPath`)
- `npm test`: Vitest runs every unit and component test in `packages/*` and `locales` at once
- `npm run e2e`: Playwright specs in `e2e/` (browser layout); not run by CI, run locally before finishing a task that has them (`npx playwright install chromium` once)
- `npm run lighthouse`: Lighthouse audit of the built site against the budgets of `docs/performance.md` (local servers, about 2 minutes; `-- --url <live URL>` for the deployed site); not run by CI
- `npm run lint`: ESLint (`typescript-eslint` strict-type-checked, `react-hooks`, `no-literal-string`)
- `npm run typecheck`: `tsc --noEmit`
- `npm run check:locales`: zh-TW and en locale key consistency
- `npm run check:ac`: AC ownership check (tests per AC: `--task <task>` on a task branch, `--wave N` on `main`)
- `npm run verify -- [--task <task> | --wave N]`: runs all of the checks above and prints only a compact table (use `--task <task>` before finishing a task; `--wave N` only on `main` once the whole wave is merged). A pass is remembered for the exact working tree, so the pre-push hook (which runs it before every push) and `wave-check` reuse it; `--fresh` reruns, `git push --no-verify` skips it once
- `node scripts/bug-context.mjs [AC-x.y ...] [path ...] [--grep words]`: for a bug fix, the ACs, owner tasks and tests to read, instead of the spec
- `node scripts/wave-analyze.mjs N`: pre-wave consistency checks of the wave's task files (run by `/wave-analyze N` before `/wave-run N`)
- `node scripts/wave-check.mjs <task>`: mechanical pre-review checks (scope, keys and paths, CI, verify)
- `node scripts/task-context.mjs <task>`: at the start of a task, prints its ACs, task file and spec files in one go; for the shared API read `packages/shared/API.md`, for test patterns read `docs/testing.md`
- `node scripts/locale-key.mjs add <key> --zh … --en …`: adds a key to both locale files
- `npm run upload`, `npm run sync`, `npm run sync-downloads`: cli entry points (implemented from W2)
- `npm run admin`: the admin tool (implemented from W2)
- `npm run dev`, `npm run build`: the site (implemented from W3)
