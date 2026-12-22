---
name: wave-analyze
description: Check an SDD wave of this repo for consistency before it starts (for example "/wave-analyze 2"). Runs scripts/wave-analyze.mjs, then one cheap read-only pass over the wave's task files against the spec and plan, and writes docs/reviews/wN-analyze.md. Use only when the owner asks to analyze a wave or before /wave-run.
disable-model-invocation: true
---

# /wave-analyze N

Run this on an up-to-date `main`, before `/wave-run N`, in the same session that will run the wave. It changes no code and no spec; it only reports.

## Steps

1. `git switch main && git pull --ff-only`.
2. Run `node scripts/wave-analyze.mjs N`. It checks mechanically:
   - every task of wave N has all sections, and its files to read exist
   - every Done criteria AC exists in the spec
   - no two tasks of the wave share editable directories or locale key prefixes
   - WARN: an auto AC whose spec file the task does not list under "Files to read"
   - WARN: an open question without an owner decision that affects an FR the wave reads

   On FAIL, stop and show the FAIL lines to the owner; do not start the judgment pass.
3. Start one `general-purpose` agent on model sonnet (haiku is enough for W0 and W5), read-only except for the report file. Prompt:

   > Analyze wave N before it starts. Read only: the wave's task files under `docs/tasks/` (those with "> Wave: N"), the spec files they list under "Files to read", `docs/plan.md`, `docs/spec/open-questions.md`, and `packages/shared/API.md` if a task depends on shared. The output of `node scripts/wave-analyze.mjs N` is: <paste>. Do not repeat its findings. Look for:
   > 1. Gaps: a spec requirement in the listed FR files that no task's Deliverables or Done criteria covers, or a Deliverable with no requirement behind it.
   > 2. Conflicts: the task file, `docs/plan.md` and the spec disagree (a technology, a path, a data shape, a priority).
   > 3. Ambiguity: an AC this wave owns that cannot be turned into a test as written (vague numbers, undefined terms, no observable result). Suggest a precise rewording.
   > 4. Contract: something a task needs from `shared` that `API.md` does not offer (that would force a contract change mid-wave).
   > 5. Blockers: open questions or HANDOFF "Before you start" items that must be decided before this wave, with the decision needed.
   > 6. Dependencies: every npm package the wave's task files or `docs/plan.md` name for this wave that is not yet in the target workspace's `package.json`, as `<package> -> <workspace>`.
   > Write the report to `docs/reviews/wN-analyze.md` in English: Blockers / Must fix before running / Should fix / Questions for the owner / Dependencies to install, each item with file and line references and a proposed fix. Write nothing else. Return at most 200 words: the Blockers and Must fix items, the dependency list and the report path.

4. Relay to the owner: the script's FAIL and WARN lines, the agent's Blockers and Must fix items, the dependencies to install, and the report path. Ask how to resolve each one and which dependencies to add.
5. Only after the owner decides: fix spec, plan or task files in a small PR (branch `docs/wN-analyze`, English title and body ending with the Claude Code attribution line), including `docs/reviews/wN-analyze.md`. In the same PR, install the approved dependencies with `npm install <package> -w <workspace>` (dev tools with `-D`), so the lockfile changes once, on `main`, and the parallel task branches never touch it. Rerun `node scripts/gen-ac-status.mjs` if task files or ACs changed, and `npm run verify`. Then continue with `/wave-run N` once it is merged.

## Never

- Edit `docs/spec/`, `docs/plan.md` or task files without the owner's decision.
- Merge a PR or push to `main`.
- Start `/wave-run` while a Blocker is open.
