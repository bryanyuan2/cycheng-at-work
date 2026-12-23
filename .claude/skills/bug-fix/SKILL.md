---
name: bug-fix
description: Fix one bug in this repo (for example "/bug-fix 71" for a GitHub issue, or "/bug-fix the map does not show on mobile"). Triages it, locates it with scripts/bug-context.mjs, writes a failing regression test, makes the smallest fix on a fix/<slug> branch, runs verify once and /code-review, then opens the PR. Use only when the owner asks to fix a bug; never for new features or spec changes.
disable-model-invocation: true
---

# /bug-fix <issue number | description>

Follow `docs/bugfix.md`; this is its checklist. Work in this session yourself; start no sub-agent.

1. Read the bug: for an issue number, `gh issue view <n> --json title,body,url` and show its `url` in the owner's browser (their global instruction). Otherwise use the owner's words.
2. Triage with the table in `docs/bugfix.md` §1. If the path is not "Bug fix", stop and tell the owner which path and why, in at most three sentences.
3. Locate: `node scripts/bug-context.mjs --grep <words>` and/or `node scripts/bug-context.mjs AC-x.y <path>`. Read only the files it points to (and `packages/shared/API.md` if `shared` is involved).
4. Branch: `git fetch -q && git switch -c fix/<slug> origin/main` if the checkout is clean; otherwise a worktree as in §3.
5. Regression test first; run only it and confirm it fails for the right reason. Tell the owner the cause in one sentence.
6. Smallest fix; rerun the test file, then `npx vitest run packages/<pkg> --reporter=dot`.
7. Commit (`fix(<scope>): …`, Co-Authored-By line), `npm run verify` once, `/code-review low fix/<slug>` (`medium` for upload, sync, admin API, JSON writes or security). If `important` findings: show them to the owner and fix those they accept.
8. Push and open the PR with the body in §5.
9. Run `/demo-restart` (also after pushing new commits to the PR). Report to the owner: the PR link, the cause, the regression test name, the restarted server URLs, and any follow-ups, in at most six lines.

## Never

- Change `packages/shared`, add a dependency, or edit the spec without the owner's yes.
- Edit task files, review reports or `ac-status.md`.
- Merge, push to `main`, or poll CI.
