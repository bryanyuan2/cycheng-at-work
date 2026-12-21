# W0 Project skeleton and CI

> Wave: 0 · Suggested model: medium

## Goal

Set up the npm workspaces skeleton, TypeScript, ESLint, Vitest and basic CI. This task writes no feature code.

## Files to read

- `CLAUDE.md`
- `docs/plan.md`
- `docs/spec/fr-09-build-deploy.md` (the CI checks)
- `docs/spec/fr-13-l10n.md` (AC-13.1, 13.4, 13.13)

## Editable directories

- Root configuration files (`package.json`, `tsconfig`, ESLint and Vitest configuration)
- `packages/*/package.json` and empty entry files
- `.github/workflows/`
- `locales/` (only the CI check script; no strings changed)

## Do not modify

- `docs/spec/`

## Deliverables

- npm workspaces: `packages/shared`, `cli`, `ui`, `admin`, `site` and `locales`
- Shared `tsconfig` and ESLint configuration (including the `no-literal-string` rule)
- CI (`.github/workflows/ci.yml`, job name fixed as `ci` so branch protection can require it):
  - Triggers: `pull_request` and pushes to `main`
  - Steps: `npm ci`, type check, lint, `npm test`, locale key consistency check (fails when zh-TW and en keys differ), `node scripts/check-ac-coverage.mjs`
  - `npm test` must run every unit and component test of every workspace at once (Vitest projects or workspace configuration covering `packages/*` and `locales`) and exit non-zero when any test fails; packages added later under `packages/` are included automatically, with no CI change
  - Playwright end-to-end tests are not in this job; the first task that writes e2e tests adds them
- In the "Commands" section of `CLAUDE.md`, note that merging to `main` needs a PR with green CI
- Root `package.json` reserves the commands `upload`, `sync`, `sync-downloads`, `admin`, `dev`, `build`, pointing at each package's empty entry for now; the matching tasks fill in the implementation later without changing the root configuration
- Vitest and Playwright configuration; test file naming per rule 11 of `CLAUDE.md`; `node scripts/check-ac-coverage.mjs --wave N` starts checking after W1 and is not enabled in W0
- The locale key consistency script removes plural suffixes (`_one`, `_other`) before comparing
- Add the actual commands to the "Commands" section of `CLAUDE.md`

## Done criteria

Every AC below has a matching automated test that passes:

- AC-13.1 (lint rule runs in CI)
- AC-13.4 (key consistency check; fails on a deliberate mismatch)
- The CI part of AC-13.13
- AC-9.3 (configuration check of CI triggers and steps; tests verify that `npm test` covers every workspace and exits non-zero when any workspace has a failing test. The configuration check may use text matching; no YAML package)

## Out of scope

- Automatic deployment to GitHub Pages (W4)
- Any feature logic

## Checklist

- [x] `npm run lint` and the type check pass
- [x] No changes outside "Editable directories"

## Test results

- `npm run typecheck`, `npm run lint`, `npm run check:locales`, `node scripts/check-ac-coverage.mjs` pass
- `npm test`: 2 test files, 21 tests, all passing (AC-9.3, AC-13.1, AC-13.4, AC-13.13); includes the fixes after the wave 0 review: lint switched to `jsx-only` and covers attribute strings, mixed plural and non-plural keys, locales failure cases, failing when there are no tests
