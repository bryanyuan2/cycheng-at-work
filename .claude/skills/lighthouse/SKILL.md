---
name: lighthouse
description: Audit the public site with Google Lighthouse against the budgets in docs/performance.md, and report what broke and why. Use when the owner asks about page speed, performance, Lighthouse or Core Web Vitals, and before the PR of a site change that adds a dependency or a request, or changes what shows before the first scroll.
---

# /lighthouse [live URL ...]

The standard is `docs/performance.md`: budgets (§1), loading rules (§3), when to run (§4), known findings (§5).

1. Run `npm run lighthouse` (about 2 minutes; `-- --url <url>` for the deployed site). Run nothing else heavy meanwhile, and never two audits at once. It needs Chrome, or `CHROME_PATH`.
2. Read the printed table only. For a budget that fails or a finding that is new, open that one audit in `.cache/lighthouse/<page>-<form>-1.json` (`audits["<id>"].details`), never the whole file.
3. For a change, compare with `origin/main` measured on the same machine in the same session (a worktree), not with the numbers of §5. A difference of 2 or 3 points, or under about 5% in a metric, is noise: rerun with `--runs 5` before calling it a change.
4. If a budget breaks, find the loading rule of §3 that the change breaks and fix that. If the fix changes what a visitor sees, it is a feature change (`docs/featurechange.md`): ask the owner first.
5. Report: PASS or FAIL, the table, what changed since the comparison, and new findings with one line of cause each. In a PR, put the table under "Tests".
6. When an audit changes the picture (a finding fixed, a new one accepted), update §5 of `docs/performance.md` in the same PR.

## Never

- Raise a budget or drop a rule to make a change pass; the owner decides.
- Point a preview build at the real S3 or CloudFront for an audit (CLAUDE.md rule 8). The deployed site's own URL is fine.
- Add Lighthouse as a dependency; the script runs a pinned version through `npx`.
