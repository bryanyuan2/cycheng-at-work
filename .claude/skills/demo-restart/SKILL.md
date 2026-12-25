---
name: demo-restart
description: Restart the local demo server(s) a change affects, so the owner sees it live. Run it after opening any PR or pushing new commits to one (CLAUDE.md requires this for every PR), or when the owner types /demo-restart. Decides site, admin, both or none from the branch's diff against main. From the main checkout it serves ports 80 and 4080; from a worktree it starts that worktree's own demo on ports derived from its PR number, never touching the main checkout or another branch's demo.
---

# /demo-restart

Run it in the checkout that has the branch checked out: the main checkout or the branch's own worktree. Never switch the main checkout's branch to show a change, and never stop a demo that belongs to another checkout.

`node scripts/demo/list.mjs --ports` prints where this checkout's demo goes:

| Checkout | site | admin |
| --- | --- | --- |
| main checkout (`main=true`) | `http://localhost/` (port 80, all interfaces) | `http://127.0.0.1:4080/` |
| worktree whose branch has a PR | `http://localhost:<10000 + PR>/` | `http://127.0.0.1:<20000 + PR>/` |
| worktree whose branch has no PR yet | port 30000-39999 (hash of the branch name) | port 40000-49999 |

Every checkout writes its demo data under its own `.cache/demo/` (`scripts/demo/data.ts` resolves `REPO_ROOT` from its own location), so demos of different worktrees never share data.

## 1. Decide what to restart

`git fetch -q && git diff --name-only origin/main...HEAD` (no output: also check `git status --short` for uncommitted changes). Classify each path; the result is the union. The "none" row wins over the others, so test files under `packages/` restart nothing.

| Paths | Restart |
| --- | --- |
| `packages/site/**` | site |
| `packages/admin/**` | admin |
| `packages/shared/**`, `packages/ui/**`, `locales/*.json`, `scripts/demo/**` (but not `scripts/demo/list.mjs` alone) | both |
| `package.json`, `package-lock.json` | both, unless `git diff origin/main...HEAD -- package.json '**/package.json'` changes only `devDependencies` or `scripts` (then none; the lockfile follows) |
| tests (`**/test/**`, `*.test.ts(x)`, `e2e/**`), `.github/**`, `docs/**`, `.claude/**`, `*.md`, other `scripts/**`, `vitest.config.ts`, `eslint.config.*`, `tsconfig*.json`, `.gitignore` | none |

Anything else: say what it is and restart both. If the result is none, tell the owner in one line that no server needed a restart, and stop.

In a worktree that has never run `npm ci` (no `node_modules` at its root), run `npm ci` there first.

## 2. Restart the site

1. Stop this checkout's old site demo: the background task you started for it, by its id; else `node scripts/demo/list.mjs --stop --site` (it stops only a site demo whose Vite process runs from this checkout's `packages/site`, whatever its port).
2. Start it with Bash `run_in_background`:
   - main checkout: `npm run demo -- --bypass-lock` (it listens on `0.0.0.0:80`; macOS allows a port below 1024 only on all interfaces). `preview_start` rewrites the port, so do not use it for this one.
   - worktree: `npm run demo -- --port <site> --strictPort --bypass-lock`.

   `--bypass-lock` lets it run beside other Vite servers of the same folder. If the port is taken by something that `list.mjs` does not show as this checkout's demo, say what holds it (`lsof -nP -iTCP:<port> -sTCP:LISTEN`) instead of killing it.
3. Wait for the `Local:` line, then open the site URL in the browser pane.

In the main checkout only: if `gallery-demo-from-admin` (port 5175, the site on the admin demo's data) was running, restart it with `preview_stop` and `preview_start {name: "gallery-demo-from-admin"}`.

## 3. Restart the admin

`preview_start` cannot run it: it builds the UI first and its page carries a per-start token.

1. Stop this checkout's old admin demo: the background task you started for it, by its id; else `node scripts/demo/list.mjs --stop --admin` (it stops only a process whose command line holds this checkout's `packages/admin/src/index.ts` and `.cache/demo/admin`). Never stop an admin without `.cache/demo/admin` in its command line: that is the owner's real admin on the real `data/`.
2. Start it with Bash `run_in_background`:
   - main checkout: `npm run demo:admin -- --no-open` (port 4080);
   - worktree: `npm run demo:admin -- --no-open --port <admin>`.
3. Wait for the `admin: <url>` line in its output (the UI build takes a few seconds), then open that URL in the browser pane. If the port is held by something else, say what holds it instead of killing it.

## 4. Report

One line per restarted server with its branch and URL, for example `site (feat/tag-bar-two-lines): http://localhost:10138/`, `admin (main checkout): http://127.0.0.1:4080/`. If a start failed, show the error lines from its output instead.

## Listing and stopping demos

- `node scripts/demo/list.mjs`: every running demo of every checkout, as branch, kind, URL, pid and checkout path.
- `node scripts/demo/list.mjs --stop [--site|--admin]`: stops this checkout's demos; `--branch <b>` targets the checkout that has `<b>` checked out instead.
- When a PR is merged or closed, stop its worktree's demos before the worktree is removed: `node scripts/demo/list.mjs --stop --branch <b>`, or `node scripts/demo/list.mjs --prune` to stop every worktree demo whose PR is merged or closed (the main checkout's demos are never pruned).

## Never

- Pass `--reset` to `demo:admin` (it wipes the owner's demo edits) unless the owner asks.
- Switch the main checkout's branch, or check a branch out there, to show a change.
- Stop a server that `list.mjs` does not show as this checkout's demo, or kill anything by port alone.
