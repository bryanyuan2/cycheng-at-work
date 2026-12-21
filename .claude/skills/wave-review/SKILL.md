---
name: wave-review
description: Review a finished SDD wave of this repo (for example "/wave-review 2"). Runs wave-check per task branch, collects the /code-review findings recorded at PR time, then one wave-reviewer; both results go into docs/reviews/wN.md. Use only when the owner asks to review a wave.
disable-model-invocation: true
---

# /wave-review N

## Steps

1. List the wave's task branches from `docs/tasks/README.md` (`task/<task>`). Each must have an open PR. If a PR is already merged, stop and tell the owner: the review comes before merging.
2. For each task, run `node scripts/wave-check.mjs <task> --wave N` yourself and keep only its last line per task (PASS/FAIL). If CI is pending, tell the owner and stop; do not poll.
3. Collect the code review findings: `/wave-run` already ran `/code-review medium` on each branch before its PR was opened and recorded the result in the PR body's "Code review" section (`gh pr view <PR#> --json body`). Run `/code-review medium <PR#>` yourself (sub-agents cannot invoke skills), without `--comment` or `--fix`, only for a PR that has no such section or that got commits after it was written. Keep the findings for step 4; fix nothing yet.
4. Start one `wave-reviewer`. Model: opus for W1, W2 (when it includes `w2-cli` or `w2-admin-core`) and W4 (`w4-sync`); sonnet otherwise (see the Review model column in `docs/tasks/README.md`). Prompt:

   > Review wave N: branches task/<a>, task/<b>. First run `node scripts/wave-check.mjs <task> --wave N` for each task, then do only judgment review. The `/code-review medium` findings per PR are below; do not repeat them, but put them in the report under "Code review (correctness)" per branch, and count a confirmed correctness bug as Must fix. <paste findings>. Write the full report to `docs/reviews/wN.md` and return at most 300 words.

5. Relay to the owner: the Must fix items (from both reviews), the merge recommendation per branch, and the report path. Do not paste the whole report.
6. If two PRs of the wave conflict in `locales/*.json`, merge `main` into the later branch locally; the `locale-json` merge driver (set by `scripts/wave-worktree.sh`) merges added keys and only stops on a key changed on both sides.
7. Ask the owner how to handle each Must fix item. Fixes go to the same PR branch (via a task-runner in that worktree, or by you only if the owner says so); CI reruns on push.

## Never

- Merge a PR. The owner merges on GitHub after CI is green.
- Apply the proposed `ac-status.md` changes here; that is `/wave-close`.
