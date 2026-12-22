---
name: wave-run
description: Start one SDD wave of this repo (for example "/wave-run 2"). Creates a worktree per task, runs a task-runner per task, runs /code-review medium on each finished branch, then pushes each branch and opens its PR. Use only when the owner asks to run or start a wave.
disable-model-invocation: true
---

# /wave-run N

Run wave N from `docs/tasks/README.md`. Run one wave per Claude Code session: start a new session for every wave, so earlier waves' context is not carried along.

## Before starting

1. `git switch main && git pull --ff-only`. The working tree must be clean.
2. Run `node scripts/wave-analyze.mjs N`; on FAIL, stop. If `docs/reviews/wN-analyze.md` does not exist on `main`, tell the owner that `/wave-analyze N` has not run and ask whether to run it first.
3. Read only the wave's row in `docs/tasks/README.md` (Tasks, Parallel, Suggested model) and step 4 of "Before you start" in `docs/tasks/HANDOFF.md`. If an open question blocks this wave, stop and ask the owner.
4. Do not read the task files or spec yourself; the task-runners do that.

## Steps

1. For each task: `scripts/wave-worktree.sh <task>`. Run `npm ci` in each new worktree (in the background is fine).
2. Start one `task-runner` per task, at most 3 in parallel, in its worktree. Model: strong = opus, medium = sonnet, low = haiku, per the Suggested model column. Prompt:

   > Run `docs/tasks/<task>.md`. Working directory: <worktree path>. Change only the directories it lists. When done, commit locally; do not push.

3. When a runner finishes, read only its short report. If it says verify FAIL or a contract problem, stop and tell the owner; do not fix it yourself.
4. Code review, before the branch is pushed: run the `/code-review` skill yourself on the task branch (sub-agents cannot invoke skills): `/code-review medium task/<task>`, without `--comment` or `--fix`. Then:
   - No `important` findings: go on to step 5.
   - `important` findings: show them to the owner and ask how to handle each one. Fixes go to the same branch through the same task-runner (`SendMessage` with the findings) or a new task-runner in that worktree; you fix only if the owner says so. Rerun `/code-review medium task/<task>` after the fixes, and push only when no `important` finding is left open, or the owner accepts the rest.
5. Push and open the PR:
   - `git -C <worktree> push -u origin task/<task>`
   - `gh pr create --base main --head task/<task> --title "<type>(<scope>): <task summary>" --body-file <tmp>` with this body (English, per CLAUDE.md conventions):

     ```
     ## Summary
     <one sentence: the task's goal>

     ## ACs
     <AC to test mapping from the runner's report, or "See Done criteria in docs/tasks/<task>.md">

     ## Code review
     `/code-review medium` before push: <one line per finding: severity, file:line, short summary, outcome (fixed / accepted by owner)>, or "No important findings".

     ## Verification
     - [x] `npm run verify -- --task <task>` passes locally
     - [ ] CI `ci` is green

     🤖 Generated with [Claude Code](https://claude.com/claude-code)
     ```
6. Do not wait on CI by polling. Tell the owner the PR links and that the next step is `/wave-review N` once CI is green. The owner merges only after `/wave-review N`.

## Never

- Merge a PR, push to `main`, or change repo settings.
- Edit files in a task worktree yourself (that is the runner's job), or change `packages/shared` outside W1.
