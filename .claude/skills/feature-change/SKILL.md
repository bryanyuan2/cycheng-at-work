---
name: feature-change
description: Change or improve the behavior of an existing feature of this repo at the owner's request (for example "/feature-change 130" for a GitHub issue, or "/feature-change the year row should start with the newest year"). Triages it (bug fix, feature change or follow-up wave), locates the ACs with scripts/bug-context.mjs, updates the spec and ACs first, then tests and code on a feat/<slug> branch, runs verify once and /code-review, and opens one PR without auto-merge. Use only when the owner asks to change an existing feature; never for bugs, new pages or changes to packages/shared.
disable-model-invocation: true
---

# /feature-change <issue number | description>

Follow `docs/featurechange.md`; this is its checklist. Work in this session yourself; start no sub-agent.

1. Read the request: for an issue number, `gh issue view <n> --json title,body,url` and show its `url` in the owner's browser (their global instruction). Otherwise use the owner's words.
2. Triage with the table in `docs/featurechange.md` §1. If the path is not "Feature change", stop and tell the owner which path and why, in at most three sentences. If the behavior is not settled, ask at most three short questions and wait.
3. Locate: `node scripts/bug-context.mjs --grep <words>` and/or `node scripts/bug-context.mjs AC-x.y <path>`. Read only the files it points to and the feature's section of its FR file (and `packages/shared/API.md` if `shared` is used).
4. Branch: `git fetch -q && git switch -c feat/<slug> origin/main` if the checkout is clean; otherwise a worktree as in §3.
5. Spec first (§4): requirement text with the owner decision and date; rewrite ACs in place, or add a new one with the next free id and one Done-criteria line in its owner task; `node scripts/gen-ac-status.mjs`; a rewritten `manual-pass` AC goes back to `todo`. Tell the owner the changed and new ACs, one line each; if you settled a choice they did not state, wait for their yes.
6. Tests first (§5): update or add the `AC-x.y:` tests, run only them and confirm they fail for the right reason; then change the code until they pass; rerun `npx vitest run packages/<pkg> --reporter=dot`. UI: locale keys through `scripts/locale-key.mjs`, English layout check, matching `e2e/*.spec.ts`; `/lighthouse` when `docs/performance.md` §4 asks for it.
7. Commit (`feat(<scope>): …`, Co-Authored-By line), `set-ac-status.mjs --set AC-x.y=auto-pass` for each new or rewritten auto AC, `npm run check:ac -- --task <owner task>`, `npm run verify` once, `/code-review low feat/<slug>` (`medium` for upload, sync, admin API, JSON writes or security). If `important` findings: show them to the owner and fix those they accept.
8. Push and open the PR with the body in §6. Do not enable auto-merge.
9. Run `/demo-restart` (also after pushing new commits to the PR). Report to the owner: the PR link, what now behaves differently, the ACs changed or added, ACs to verify again by hand, the restarted server URLs, and any follow-ups, in at most seven lines.

## Never

- Change `packages/shared`, a data file format, or add a dependency: that is a wave or a `deps/` PR, the owner decides.
- Delete an AC, or edit a task file beyond the one Done-criteria line for a new AC.
- Write code before the spec and ACs state the new behavior.
- Enable auto-merge, merge, push to `main`, or poll CI.
