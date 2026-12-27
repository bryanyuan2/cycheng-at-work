# Change workflows

Every change to this repo takes one of three paths: a **wave**, a **feature change** or a **bug fix**. This page explains how to choose a path and what each path looks like from start to merge. The detailed rules stay in each path's own document; this page only links to them:

| Path | Detailed rules | Commands |
|---|---|---|
| Wave | `docs/tasks/README.md`, `docs/tasks/HANDOFF.md` | `/wave-analyze N`, `/wave-run N`, `/wave-review N`, `/wave-close N` |
| Feature change | `docs/featurechange.md` | `/feature-change <issue or description>` |
| Bug fix | `docs/bugfix.md` | `/bug-fix <issue or description>` |
| Performance check (part of any path) | `docs/performance.md` | `/lighthouse [live URL]` |

Workflow and tooling changes (scripts, skills, agents) are none of the three: they follow the bug fix steps or go in a docs PR of their own, in a session of their own, and their PRs get auto-merge.

## 1. Choosing a path

Triage comes first, before any branch is created. Go down the questions in order and take the first path that matches.

```mermaid
flowchart TD
  A[Owner request or issue] --> B{Does the code break an existing AC<br/>or spec requirement, or is it plainly wrong?}
  B -- yes --> BF[Bug fix]
  B -- no --> C{Is the wanted behavior settled?}
  C -- no --> Q[Ask the owner, at most three questions] --> C
  C -- yes --> D{Needs a change to packages/shared<br/>or to a data file format?}
  D -- yes --> W[Follow-up wave]
  D -- no --> E{New page, route or data flow;<br/>more than 2 packages or about 8 code files;<br/>or splits into parallel tasks?}
  E -- yes --> W
  E -- no --> FC[Feature change]
```

Two findings stop every path until the owner decides:

- **A change to `packages/shared`** (schemas, types, exports). In a bug fix it may go ahead after the owner's yes, with `packages/shared/API.md` regenerated in the same PR; in a feature change it always means a wave.
- **A new npm dependency.** It lands first in its own `deps/<name>` PR on `main`, so the lockfile changes once and never in a task or fix branch. Then the original path continues.

A performance problem takes the same triage, against the budgets of `docs/performance.md` §1: a budget that `main` already breaks is a bug fix; a fix that changes what a visitor sees is a feature change; a new budget or a changed one is the owner's decision. See §5.

A bug fix that grows (more than about 3 bugs on the same files, or one fix over about 5 files across packages) goes back to the owner, who may turn it into a wave.

### Comparison

| | Wave | Feature change | Bug fix |
|---|---|---|---|
| What it is | New work or a large change planned from the spec | An existing feature behaves differently | The code does not do what the spec already says |
| Spec | Changed in a separate spec PR before the wave | Changed in the same PR as the code | Not changed |
| ACs | New task file owns new ACs | Rewritten in place, or one new AC added to an existing task | Unchanged; a regression test may name an existing AC |
| Task file | Yes, one per task | No (one Done-criteria line for a new AC) | No |
| Branch | `task/<task>`, one worktree per task | `feat/<slug>` | `fix/<slug>` |
| Sessions | One per wave, with sub-agents (`task-runner`, `wave-reviewer`) | One, no sub-agents | One, no sub-agents |
| Parallel | Up to 3 tasks per wave | Up to 3 sessions in all (fixes included), never on the same files | Same |
| Test order | Task-runner writes the AC tests | Tests changed first, then code | Failing regression test first, then the smallest fix |
| Code review | `/code-review medium` per branch | `/code-review low` (`medium` for risky areas) | `/code-review low` (`medium` for risky areas) |
| Wave review | `wave-reviewer`, report in `docs/reviews/wN.md` | None | None |
| `ac-status.md` | Updated in a `docs/wN-status` PR after merge | Updated in the same PR | Not touched |
| Lighthouse (`/lighthouse`) | Before the PR of a site task that changes what loads or shows first | Same | Same; a broken budget is itself a bug |
| Auto-merge | No, the owner merges | No, the owner merges | No, the owner merges |

"Risky areas" are upload, sync, the admin API, JSON writes and security checks.

## 2. Wave

A wave is a set of task files that run together. It is used for new features, anything that changes the `shared` contract or a data format, and any change too large for one session. A follow-up wave takes a decimal number (3.1, 4.1 … 4.97) and is inserted between existing waves; see "Order" in `docs/tasks/README.md`.

### 2.1 Before the wave: the spec PR

1. The owner and Claude settle the design (often with a prototype in `docs/prototypes/`).
2. On a `docs/<name>-spec` branch: change the FR files in `docs/spec/`, add or rewrite ACs, write the task files `docs/tasks/wN-<name>.md` in the required format (Goal, Files to read, Editable directories, Do not modify, Deliverables, Done criteria, Out of scope), add the wave's row to `docs/tasks/README.md`, and a sentence to `docs/plan.md` §2 explaining why the wave exists.
3. Run `node scripts/gen-ac-status.mjs` and `npm run verify`, open the PR. A docs PR gets auto-merge.
4. A new dependency the wave needs goes in its own `deps/<name>` PR, or in the analyze PR below.

### 2.2 `/wave-analyze N` (step 0)

Run on an up-to-date `main`, in the session that will run the wave.

1. `node scripts/wave-analyze.mjs N` checks the task files mechanically (sections, files exist, ACs exist, no shared editable directories or locale prefixes). A FAIL stops here.
2. One read-only agent checks for gaps, conflicts, untestable ACs, missing `shared` contract, blockers and dependencies to install, and writes `docs/reviews/wN-analyze.md`.
3. The owner decides each Blocker and Must-fix item. The fixes, the report and the approved `npm install`s go in a `docs/wN-analyze` PR. The wave does not start while a Blocker is open.

### 2.3 `/wave-run N` (steps 1 to 3)

Start a new session for every wave.

1. `scripts/wave-worktree.sh <task>` for each task: a worktree `../<repo>-<task>` on branch `task/<task>`, plus the `locale-json` merge driver. `npm ci` in each.
2. One `task-runner` per task, at most 3 in parallel, on the task file's suggested model (strong, medium or low). Each changes only its editable directories, writes a test per `auto` AC, ticks its Done criteria and commits locally.
3. A runner that reports a verify FAIL or a contract problem stops the wave; the owner decides.
4. The main session runs `/code-review medium task/<task>` on each finished branch. `important` findings go to the owner; fixes go back to the same runner on the same branch.
5. Push each branch and open its PR (summary, AC mapping, code review result, verification checklist). Run `/demo-restart` in the worktree.

### 2.4 `/wave-review N` (steps 4 and 5)

Once CI is green on every PR of the wave and before any is merged:

1. `node scripts/wave-check.mjs <task>` per branch (scope, keys and paths, CI, verify).
2. One `wave-reviewer` does the judgment review (AC coverage, out-of-scope changes, locales, TypeScript and React rules) and writes `docs/reviews/wN.md`.
3. The owner handles the Must-fix items (pushed to the same PR) and merges the PRs one by one on GitHub. A PR behind `main` gets `main` merged into it first; CI reruns.

### 2.5 `/wave-close N` (steps 6 and 7)

After every task PR is merged:

1. Pull `main`, remove the wave's worktrees, delete the local task branches (`git branch -d` only).
2. On `docs/wN-status`: `node scripts/set-ac-status.mjs --wave N`, compared with the review's proposal; add `docs/reviews/wN.md`; `npm run verify -- --wave N`.
3. Open the status PR. The next wave starts in a new session.

### 2.6 W5

W5 (`w5-verify`) is the only wave that touches real AWS. The owner runs it step by step with `/w5-step` and `/upload-photos`; see `docs/verification/w5/README.md`. Every `manual` and `real-aws` AC is checked there.

## 3. Feature change

The middle path: the owner wants an existing feature to behave differently, the change fits in one or two packages, and neither `shared` nor a data format changes. Spec, ACs, tests and code go in one PR. Run `/feature-change <issue or description>` in a new session.

1. **Triage** with the table in `docs/featurechange.md` §1. If the behavior is not settled, ask at most three short questions first.
2. **Locate** with `node scripts/bug-context.mjs --grep <words>` or `… AC-x.y <path>`. Read only what it points to and the feature's section of its FR file.
3. **Branch** `feat/<slug>` from `origin/main`, or a worktree if the main checkout is not clean.
4. **Spec first**: edit the requirement sentence with the owner decision and date; rewrite the affected ACs in place (keep the id) or add one with the next free id and one Done-criteria line in its owner task; never delete an AC. `node scripts/gen-ac-status.mjs`; a rewritten `manual-pass` AC goes back to `todo`. Tell the owner the changed ACs before writing code.
5. **Tests first, then code**: update or add the `AC-x.y:` tests, watch them fail, change the code until they pass, rerun the touched packages. UI changes: locale keys through `scripts/locale-key.mjs`, the English layout at phone, tablet and desktop widths, the matching `e2e/*.spec.ts`, and `/lighthouse` when `docs/performance.md` asks for it.
6. **Check once**: commit `feat(<scope>): …`, mark the ACs `auto-pass`, `npm run check:ac -- --task <owner task>`, `npm run verify` once, `/code-review low feat/<slug>`.
7. **PR** with the Change, Spec, ACs, Tests, Code review and Follow-ups sections. No auto-merge. Run `/demo-restart`. The owner checks it by hand and merges.

## 4. Bug fix

The code does not do what the spec or an AC already says, or is plainly wrong (crash, data loss, wrong output). Nothing in the spec changes. Run `/bug-fix <issue or description>` in a new session.

1. **Triage** with the table in `docs/bugfix.md` §1. A missing or wrong requirement is not a bug: it goes to the owner, then to a feature change or a wave.
2. **Locate** with `node scripts/bug-context.mjs`; read only what it points to. Never read whole spec files, task files or reviews.
3. **Branch** `fix/<slug>` from `origin/main`, or a worktree.
4. **Reproduce**: write the regression test first (`AC-x.y: regression: …` when an AC covers it, otherwise `regression: …`) and watch it fail for the right reason.
5. **Fix**: the smallest change that turns it green. No refactors or "while I'm here" edits; those are follow-ups in the PR.
6. **Check once**: commit `fix(<scope>): …`, `npm run verify` once, `/code-review low fix/<slug>`.
7. **PR** with the Bug, Cause, Fix, Regression test, Code review and Follow-ups sections. No auto-merge. Run `/demo-restart`. The owner merges once `ci` is green.

A fix leaves task files, `docs/reviews/` and `ac-status.md` alone; a touched `manual-pass` AC is named in the PR so the owner checks it again.

## 5. Performance (Lighthouse)

The public site has Lighthouse budgets for the wall (`/`) and a photo page, on mobile and desktop: scores for Performance, Accessibility, Best Practices and SEO, and limits on LCP, TBT and CLS. The standard is `docs/performance.md`: budgets (§1), how to measure (§2), loading rules (§3), when to run (§4) and the last audit with its known findings (§5). `/lighthouse` runs the audit and reports. CI does not run Lighthouse, as shared runners make its timings unreliable; it checks only the main script's size and the resource hints.

### 5.1 When it runs

| Situation | Lighthouse |
|---|---|
| A site change (any path) that adds a dependency, adds or moves a request, or changes what shows before the first scroll | `/lighthouse` before the PR; the table goes under "Tests" in the PR body |
| Such a change after it is deployed | Once, on the live URL: `npm run lighthouse -- --url <live URL>` |
| The owner asks about speed, Core Web Vitals or Lighthouse | `/lighthouse`, locally or on the live URL |
| Data, docs, admin-only or test-only changes | Not run |

The admin tool has no budgets; its audit (`docs/performance.md` §6) runs only when the owner asks.

### 5.2 How to read a result

1. Run `npm run lighthouse` with nothing else busy on the machine: median of 3 runs, about 2 minutes, built from the real `data/` with generated images, never touching AWS.
2. Read only the printed table. For a failing budget or a new finding, open that single audit in `.cache/lighthouse/<page>-<form>-1.json`, never the whole report.
3. Compare a change with `origin/main` measured on the same machine in the same session (a worktree), not with the numbers in `docs/performance.md`. A difference of 2 or 3 points, or under about 5% in a metric, is noise: rerun with `--runs 5` before calling it a change.

### 5.3 When a budget breaks

1. Find the loading rule of `docs/performance.md` §3 that the change breaks (main script size, request chains, hints that do not match the request, a lazy main image, unreserved space, third parties on the wall, accessible names) and fix that.
2. Which path the fix takes:
   - The change being made broke it: fix it on the same branch, before the PR.
   - `main` already breaks it: a bug fix (`fix/<slug>`), with the Lighthouse table before and after in the PR.
   - The fix changes what a visitor sees (a different image size, a placeholder, wording): a feature change; ask the owner first.
   - The fix needs a new dependency or a data format change: the owner decides, as in §1.
3. Never raise a budget or drop a rule to make a change pass. When an improvement holds, the budget can be lowered: in `docs/performance.md` §1 and `scripts/lighthouse/lib.mjs` together (a test compares them), in a docs PR.
4. When an audit changes the picture (a finding fixed, a new one accepted), update §5 of `docs/performance.md` in the same PR.

## 6. Rules common to every path

- **Through a PR only.** Everything reaches `main` through a PR that merges only with a green `ci` job and the latest `main`. Never merge into `main` locally or push to it.
- **One task, one session.** Each wave, feature change and bug fix starts in a new session (or after `/clear`). Workflow changes get their own session too.
- **Worktrees.** The main checkout serves the demo on ports 80 (site) and 4080 (admin) and never switches to a PR's branch to show it. A worktree serves its own demo on 10000 + PR (site) and 20000 + PR (admin). `node scripts/demo/list.mjs` lists them; stop a worktree's demo when its PR is merged or closed.
- **After every PR or push to one**, run `/demo-restart` in the checkout that has the branch.
- **Auto-merge** only for docs, CI, tooling, refactor, config, data and status PRs; when unsure, leave it off. Waves, feature changes and bug fixes are verified and merged by the owner.
- **Verification.** `auto` ACs need a passing test named after the AC; `manual` and `real-aws` ACs get no fake tests and go to the W5 checklist. Development and tests never use real AWS.
- **Strings.** Every user-visible string lives in both locale files, added with `node scripts/locale-key.mjs add`, under a prefix the task allows.
- **Run the full check once.** Targeted tests while iterating; `npm run verify` once at the end. The pre-push hook reuses its pass for the same working tree.
- **Commits and PRs** are in English, end with the Co-Authored-By line, and PR bodies end with the Claude Code attribution line.
- **Performance.** A site change that changes what loads or shows first keeps the budgets and loading rules of `docs/performance.md`; see §5 above.
- **Never poll CI.** Report the PR link and stop; the owner, or the app's CI watcher, takes it from there.

## 7. Branch names at a glance

| Branch | Used for | Merged by |
|---|---|---|
| `docs/<name>-spec` | Spec and task files of a coming wave | Auto-merge |
| `docs/wN-analyze` | Fixes from `/wave-analyze N`, plus approved dependencies | Auto-merge |
| `deps/<name>` | One new npm dependency, approved by the owner | Owner |
| `task/<task>` | One task of a wave | Owner, after `/wave-review` |
| `docs/wN-status` | `ac-status.md` and `docs/reviews/wN.md` after a wave | Auto-merge |
| `feat/<slug>` | A feature change | Owner |
| `fix/<slug>` | A bug fix | Owner |
