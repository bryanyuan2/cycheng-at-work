---
name: wave-close
description: Close an SDD wave of this repo after the owner merged its PRs (for example "/wave-close 2"). Pulls main, removes the wave's worktrees and opens the docs/wN-status PR. Use only when the owner says the wave's PRs are merged.
disable-model-invocation: true
---

# /wave-close N

## Steps

1. Confirm every task PR of the wave is merged: `gh pr list --state merged --head task/<task>`. If one is not, stop and tell the owner.
2. `git switch main && git pull --ff-only`.
3. For each task: `git worktree remove <worktree>` and `git branch -d task/<task>`. Use `-d` only (it refuses unmerged branches); if it refuses, stop and ask.
4. `git switch -c docs/wN-status`. Run `node scripts/set-ac-status.mjs --wave N --dry-run`, compare it with the changes proposed in `docs/reviews/wN.md`, and tell the owner about any difference. Then run it without `--dry-run`, plus `--set AC-x.y=<status>` for anything the owner decided otherwise. Do not edit the table by hand. Add `docs/reviews/wN.md` to the commit.
5. Run `npm run verify -- --wave N`. All steps must PASS.
6. Commit (`docs: mark wave N ACs`, ending with the repo's Co-Authored-By line), push, `gh pr create --base main` with a short English body listing the status changes, ending with the Claude Code attribution line.
7. Tell the owner the PR link and that the next wave should start in a new session with `/wave-run N+1`.

## Never

- Merge the status PR, delete remote branches, or use `git branch -D`.
