---
name: demo-restart
description: Restart the local demo server(s) a change affects, so the owner sees it live. Run it after opening any PR or pushing new commits to one (CLAUDE.md requires this for every PR), or when the owner types /demo-restart. Decides site, admin, both or none from the branch's diff against main, and restarts nothing for a branch that only lives in a worktree.
---

# /demo-restart

The demo servers run from the main checkout, so run this there, on the branch whose change the owner should see. If you are in a worktree (`git rev-parse --git-dir` differs from `git rev-parse --git-common-dir`), restart nothing: tell the owner in one line that the change is on `<branch>` in a worktree and the demo shows it only once that branch is checked out in the main checkout.

## 1. Decide what to restart

`git fetch -q && git diff --name-only origin/main...HEAD` (no output: also check `git status --short` for uncommitted changes). Classify each path; the result is the union. The "none" row wins over the others, so test files under `packages/` restart nothing.

| Paths | Restart |
| --- | --- |
| `packages/site/**` | site |
| `packages/admin/**` | admin |
| `packages/shared/**`, `packages/ui/**`, `locales/*.json`, `scripts/demo/**` | both |
| `package.json`, `package-lock.json` | both, unless `git diff origin/main...HEAD -- package.json '**/package.json'` changes only `devDependencies` or `scripts` (then none; the lockfile follows) |
| tests (`**/test/**`, `*.test.ts(x)`, `e2e/**`), `.github/**`, `docs/**`, `.claude/**`, `*.md`, other `scripts/**`, `vitest.config.ts`, `eslint.config.*`, `tsconfig*.json`, `.gitignore` | none |

Anything else: say what it is and restart both. If the result is none, tell the owner in one line that no server needed a restart, and stop.

## 2. Restart the site (port 5173)

`preview_list`; `preview_stop` any running `gallery-demo`, then `preview_start {name: "gallery-demo"}` (from `.claude/launch.json`). If `gallery-demo-from-admin` (port 5175, the site on the admin demo's data) was running, restart it the same way.

## 3. Restart the admin

`preview_start` cannot run it: it listens on a random port with a per-start token.

1. Stop the old one: the background task you started for it, by its id; else the process whose command line contains both `packages/admin/src/index.ts` and `.cache/demo/admin` (`pgrep -fl`, then `kill <pid>`). Never stop an admin without `.cache/demo/admin` in its command line: that is the owner's real admin on the real `data/`.
2. `npm run demo:admin -- --no-open` with Bash `run_in_background`. Wait for the `admin: <url>` line in its output (the UI build takes a few seconds), then open that URL in the browser pane.

## 4. Report

One line per restarted server with its URL, for example `site: http://localhost:5173`, `admin: http://127.0.0.1:<port>/…`. If a start failed, show the error lines from its output instead.

## Never

- Pass `--reset` to `demo:admin` (it wipes the owner's demo edits) unless the owner asks.
- Start a server from a worktree, or restart for a branch that is not checked out in the main checkout.
