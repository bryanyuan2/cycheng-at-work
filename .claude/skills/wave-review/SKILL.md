---
name: wave-review
description: Review a finished SDD wave of this repo (for example "/wave-review 2"). Runs wave-check per task branch, then one wave-reviewer, whose report goes into docs/reviews/wN.md. Code review runs per branch in /wave-run, not here. Use only when the owner asks to review a wave.
disable-model-invocation: true
---

# /wave-review N

## Steps

1. List the wave's task branches from `docs/tasks/README.md` (`task/<task>`). Each must have an open PR. If a PR is already merged, stop and tell the owner: the review comes before merging.
2. For each task, run `node scripts/wave-check.mjs <task>` yourself, once. Keep its full output for step 3 and show the owner only its last line (PASS/FAIL). If CI is pending, tell the owner and stop; do not poll.
3. Start one `wave-reviewer`. Model: opus for W1, W2 (when it includes `w2-cli` or `w2-admin-core`) and W4 (`w4-sync`); sonnet otherwise (see the Review model column in `docs/tasks/README.md`). Prompt:

   > Review wave N: branches task/<a>, task/<b>. The `wave-check` output per branch is below; do not run it again, do only judgment review. <paste each wave-check output>. Write the full report to `docs/reviews/wN.md` and return at most 300 words.

4. Relay to the owner: the Must fix items, the merge recommendation per branch, and the report path. Do not paste the whole report.
5. If two PRs of the wave conflict in `locales/*.json`, merge `main` into the later branch locally; the `locale-json` merge driver (set by `scripts/wave-worktree.sh`) merges added keys and only stops on a key changed on both sides.
6. Ask the owner how to handle each Must fix item. Fixes go to the same PR branch (via a task-runner in that worktree, or by you only if the owner says so); CI reruns on push.

## Never

- Merge a PR. The owner merges on GitHub after CI is green.
- Apply the proposed `ac-status.md` changes here; that is `/wave-close`.
