# English locale review

Status: **template, not run**. Runbook step 31 in [README.md](README.md).

Covers: DoD C "the English locale file has been reviewed".

## Run

1. Read `locales/en.json` end to end, next to the running site and admin tool in English
   (`npm run demo`, `npm run demo:admin`, or the deployed site).
2. Fix wording with `node scripts/locale-key.mjs` (both locale files in one change). Changes to
   `locales/` are code-adjacent: make them in a separate PR, not on `task/w5-verify`.
3. `npm run check:locales`.

## Paste back

| Key | Old English | New English | Reason |
| --- | --- | --- | --- |
| | | | |

- Number of keys reviewed:
- PR with the corrections (or "no corrections needed"):
- `check:locales` result:

## Pass conditions

- Every key was read; each correction is merged through its PR; `check:locales` passes.

## Result

- Date reviewed:
- Outcome:
- Notes:
