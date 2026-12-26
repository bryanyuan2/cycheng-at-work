# Feature changes

A feature change improves or changes the behavior of something that already exists, at the owner's request (for example "the admin's common tags should show the most-used tags"). It is the middle path between a bug fix (`docs/bugfix.md`) and a follow-up wave (`docs/tasks/README.md`): the spec changes, but the change is small enough for one session. One session, one `feat/<slug>` branch, one PR that carries the spec change and the code together. No task file, no `/wave-analyze`, no `wave-reviewer` and no status PR. `/feature-change <issue number or description>` runs the steps below.

## 1. Triage first (decides the path)

| Finding | Path |
|---|---|
| The code breaks an existing AC or spec requirement, or is plainly wrong | Bug fix: `docs/bugfix.md` |
| The change needs a change to `packages/shared` (schemas, types, exports) or to the format of a data file (a migration) | Follow-up wave: spec PR (`docs/<name>-spec`), then `/wave-analyze` and `/wave-run` |
| The change needs a new npm dependency | Stop: the owner decides; the dependency lands first in its own `deps/<name>` PR on `main`, then this path or a wave continues |
| The change touches more than two packages, or more than about 8 files of code (tests not counted), or splits naturally into tasks that could run in parallel | Follow-up wave |
| The change adds a new page, a new route or a new data flow rather than changing an existing one | Follow-up wave |
| The behavior is not settled: the request leaves a choice open that a user would notice (wording, order, what is shown when, what happens on an edge case) | Ask the owner first, in at most three short questions; continue once it is settled |
| Otherwise: an existing feature behaves differently, in one or two packages | Feature change: this file |

A workflow change (scripts, skills, agents) is not a feature change; it follows `docs/bugfix.md` or its own docs PR.

## 2. Locate without reading the whole spec

```
node scripts/bug-context.mjs --grep <words from the request>   # which ACs the change touches
node scripts/bug-context.mjs AC-x.y <file the change touches>
```

It prints each AC's text, spec file, kind, owner tasks and status, every test naming it (file:line), the tasks whose editable directories hold a path, and the tests importing it. Read only those files, plus the section of the FR file that describes the feature (not the whole FR file, not other FR files). For `shared` read `packages/shared/API.md`, never its source; for test patterns read `docs/testing.md`. Do not read `docs/reviews/` or whole task files.

## 3. Branch

- Main checkout clean: `git switch -c feat/<slug> origin/main` (after `git fetch`).
- Otherwise, or several changes at once: `git worktree add ../<repo>-feat-<slug> -b feat/<slug> origin/main`, then `npm ci` there. Its demo runs from that worktree on its own ports (`/demo-restart`); do not check the branch out in the main checkout to show it. At most 3 sessions in parallel (bug fixes included), never two on the same files.

## 4. Spec first

Change the spec before the code, in the same branch:

1. **Requirement text**: edit the sentence(s) of the FR file that describe the feature. Mark the change with the owner's decision and the date, as earlier changes do (for example "since the owner decision of 2026-12-24").
2. **ACs**:
   - The new behavior replaces what an AC checks: rewrite that AC in place, keeping its id. Prefer this.
   - The new behavior is not covered by any AC: add one with the next free id of that FR (`AC-x.y`, after the last one in the file), with a verification kind (`auto` unless it needs real devices, real GitHub or real AWS).
   - An AC no longer applies: do not delete it; rewrite it to state the new behavior, or, if nothing replaces it, ask the owner whether to mark it `waived`.
3. **Owner of a new AC**: every AC needs exactly one owner task (`scripts/check-ac-coverage.mjs`, run by CI). Add the new id to the `## Done criteria` of the task that owns the neighbouring ACs of the same feature (the one `bug-context.mjs` names), on its own line: `- AC-x.y (feature change feat/<slug>)`. Change nothing else in the task file. A rewritten AC keeps its owner.
4. **Tracking table**: `node scripts/gen-ac-status.mjs` (keeps statuses). A rewritten AC whose status was `manual-pass` goes back to `todo` (`node scripts/set-ac-status.mjs --set AC-x.y=todo`) and is named in the PR so the owner verifies it again.
5. Tell the owner the changed and new ACs, one line each. If you settled a choice the owner did not state, ask before writing code.

## 5. Tests first, then code

1. For each changed AC, update its tests to the new behavior; for each new AC, write its test, named `AC-x.y: <what it checks>` (CLAUDE.md rule 11), in the test file that already holds that feature's tests. Run only them and watch them fail for the right reason: `npx vitest run <test file> -t "AC-x.y"`.
2. Change the code until they pass. Keep the change to the behavior asked for; no refactors, renames or "while I'm here" edits (note them in the PR as follow-ups).
3. Tests of other ACs that now fail: if the AC itself is affected by the new behavior, it belongs in step 4 (rewrite it, tell the owner); otherwise the code is wrong, not the test.
4. Rerun the touched packages: `npx vitest run packages/<pkg> --reporter=dot`.
5. UI changes: strings only through `node scripts/locale-key.mjs add`, under the prefix the existing strings of that component use; a string that changes meaning gets its text changed in both locales in the same change. Check the English layout at phone, tablet and desktop widths (rule 10); run the matching `e2e/*.spec.ts` if one exists, and update it when the change is visible there. A site change that adds a dependency, a request, or anything shown before the first scroll also gets a `/lighthouse` run (`docs/performance.md`); put its table in the PR under "Tests".
6. All other CLAUDE.md rules hold: mocks only, atomic JSON writes with fixed order, English everywhere but `locales/zh-TW.json`.

## 6. Check once, review, push

1. Commit: `feat(<scope>): <what now behaves differently>`, body: what changed, the ACs changed or added, and the owner decision with its date, in a few lines, ending with the Co-Authored-By line. The spec and the code may be one commit or two (`docs(spec): …` then `feat(…): …`).
2. Once the tests pass: `node scripts/set-ac-status.mjs --set AC-x.y=auto-pass` for each new or rewritten `auto` AC, and `npm run check:ac -- --task <owner task>` to confirm each has a test naming it.
3. `npm run verify` once. It remembers a pass for the exact working tree, so the pre-push hook reuses it; `--fresh` forces a rerun.
4. `/code-review low feat/<slug>`; use `medium` when the change touches upload, sync, the admin API, JSON writes or security checks. Fix `important` findings, amend, and rerun only the touched package's tests and `npm run verify`.
5. `git push -u origin feat/<slug>`, then `gh pr create --base main` with:

   ```
   ## Change
   <what the owner asked for and what now behaves differently; Closes #N>

   ## Spec
   <FR file and the requirement sentence changed, in one or two lines>

   ## ACs
   - AC-x.y (rewritten): <one line>
   - AC-x.z (new, owner w4.2-admin): <one line>
   - Needs your check again (was manual-pass): <ACs, or "None">

   ## Tests
   `<test file>`: "<test name>" (changed / new)

   ## Code review
   `/code-review <level>`: <findings and outcome, or "No important findings">

   ## Follow-ups
   <out-of-scope issues noticed, or "None">

   🤖 Generated with [Claude Code](https://claude.com/claude-code)
   ```

6. Do not enable auto-merge, do not poll CI and do not merge: a feature change is verified by the owner by hand, who merges once `ci` is green. Run `/demo-restart` after opening the PR and after every later push to it, in the checkout that has the branch (a worktree gets its own demo URL; report it).

## Bookkeeping

- Leave `docs/reviews/` alone; task files change only by the one Done-criteria line of §4.3.
- Add a sentence to `docs/plan.md` only when the change alters a design decision listed there (§4 "Main technical decisions"); otherwise leave it.

## Saving tokens

- Start each feature change in a new session (or after `/clear`), never inside a wave session. Small, related changes the owner asks for together may share one session, one branch each.
- No sub-agents: the session already holds the context a sub-agent would have to rebuild. A medium model is enough for most changes; use the strong one for upload, sync, the admin API or JSON writes.
- Targeted tests while iterating; the full `npm run verify` once, at the end.
- Never paste whole test or verify output into the conversation or the PR; use the summary lines.
