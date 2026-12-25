# Bug fixes

A bug fix is not a wave. It needs no task file, no `/wave-analyze`, no `wave-reviewer` and no status PR. One session, one `fix/<slug>` branch, one PR. `/bug-fix <issue number or description>` runs the steps below.

## 1. Triage first (decides the path)

| Finding | Path |
|---|---|
| The code breaks an existing AC or spec requirement, or is plainly wrong (crash, data loss, wrong output) | Bug fix: this file |
| The wanted behavior is not in the spec, or an AC itself is wrong | Not a bug fix: the owner decides; a change to an existing feature goes through `/feature-change` (`docs/featurechange.md`), anything larger through a spec change (`docs/<name>-spec` PR) and a follow-up wave (`docs/tasks/README.md`) |
| The fix needs a change to `packages/shared` (schemas, types, exports) | Stop: the owner decides (CLAUDE.md rule 9); after a yes, regenerate `packages/shared/API.md` in the same PR |
| The fix needs a new npm dependency | Stop: the owner decides; the lockfile changes only in its own PR on `main` |
| Only reproducible on real AWS, real devices or real GitHub | The owner reproduces it; automate what can be (a config check), list the rest in the PR |
| More than about 3 bugs that touch the same files, or one fix over about 5 files across packages | Ask the owner whether to make it a follow-up wave instead |

## 2. Locate without reading the spec

```
node scripts/bug-context.mjs --grep <words from the report>   # which ACs the bug touches
node scripts/bug-context.mjs AC-x.y <file the stack trace names>
```

It prints each AC's text, kind, owners and status, every test naming it (file:line), the tasks whose editable directories hold a path, and the tests importing it. Read only those files. For `shared` read `packages/shared/API.md`, never its source; for test patterns read `docs/testing.md`. Do not read `docs/tasks/*.md`, `docs/reviews/` or whole spec files.

## 3. Branch

- Main checkout clean: `git switch -c fix/<slug> origin/main` (after `git fetch`).
- Otherwise, or several fixes at once: `git worktree add ../<repo>-fix-<slug> -b fix/<slug> origin/main`, then `npm ci` there. Its demo runs from that worktree on its own ports (`/demo-restart`); do not check the branch out in the main checkout to show it. At most 3 fix sessions in parallel, never two on the same files.

## 4. Reproduce, then fix

1. Write the regression test first and watch it fail for the right reason. Run only it: `npx vitest run <test file> -t "<name>"`.
   - Covered by an AC: name it `AC-x.y: regression: <what broke>` (it then also counts for the AC, CLAUDE.md rule 11), in the test file that already holds that AC's tests.
   - No AC covers it: name it `regression: <what broke>` (add `#<issue>` when there is one).
2. Make the smallest change that turns it green. No refactors, renames or "while I'm here" edits; note them in the PR as follow-ups instead.
3. Rerun the test file, then the touched package: `npx vitest run packages/<pkg> --reporter=dot`. Fix only what the change broke.
4. UI fixes: strings only through `node scripts/locale-key.mjs` under the prefix the existing strings of that component use; check the English layout (rule 10); run the matching `e2e/*.spec.ts` if one exists.
5. All other CLAUDE.md rules hold: mocks only, atomic JSON writes with fixed order, English everywhere but `locales/zh-TW.json`.

## 5. Check once, review, push

1. Commit: `fix(<scope>): <what now works>`, body: cause and fix in two or three lines, ending with the Co-Authored-By line.
2. `npm run verify` once. It remembers a pass for the exact working tree, so the pre-push hook (and `wave-check`) reuse it instead of running everything again; `--fresh` forces a rerun.
3. `/code-review low fix/<slug>`; use `medium` when the fix touches upload, sync, the admin API, JSON writes or security checks. Fix `important` findings, amend, and rerun only the touched package's tests and `npm run verify`.
4. `git push -u origin fix/<slug>`, then `gh pr create --base main` with:

   ```
   ## Bug
   <what the owner saw; Fixes #N>

   ## Cause
   <one or two sentences>

   ## Fix
   <what changed and why it is the smallest fix>

   ## Regression test
   `<test file>`: "<test name>" (fails before, passes after)

   ## Code review
   `/code-review <level>`: <findings and outcome, or "No important findings">

   ## Follow-ups
   <out-of-scope issues noticed, or "None">

   🤖 Generated with [Claude Code](https://claude.com/claude-code)
   ```

5. Do not poll CI and do not merge; the owner merges once `ci` is green. Run `/demo-restart` after opening the PR and after every later push to it, in the checkout that has the branch (a worktree gets its own demo URL; report it).

## Bookkeeping

- Leave `docs/tasks/*.md`, `docs/reviews/` and `docs/tasks/ac-status.md` alone. An AC whose status was `manual-pass` and is touched by the fix: say so in the PR so the owner can verify it again.
- A fix of the workflow itself (scripts, skills, agents) follows the same steps; its tests live in `locales/*.test.ts` like the other script tests.

## Saving tokens

- Start each fix in a new session (or after `/clear`), never inside a wave session. Small, related fixes found together may share one session, one branch per fix.
- No sub-agents for a single fix: the session already holds the context a sub-agent would have to rebuild. A cheaper model is enough for most fixes; use the strong one for upload, sync, dedup or concurrency bugs.
- Targeted tests while iterating; the full `npm run verify` once, at the end.
- Never paste whole test or verify output into the conversation or the PR; use the summary lines.
