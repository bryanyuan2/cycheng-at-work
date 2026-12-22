# Open questions

Status: **template, not run**. Runbook step 32 in [README.md](README.md).

Covers: DoD C "every open question (`open-questions.md`) is resolved".

## Remaining entries

At preparation time `docs/spec/open-questions.md` has two entries without an owner decision:

| # | Question | Current default | Owner decision | Date |
| --- | --- | --- | --- | --- |
| 9 | Whether share links show a thumbnail preview | P1, a static page per photo generated at build time (implemented in W4) | | |
| 14 | Default for original downloads | Off by default, enabled per photo or per batch (implemented) | | |

## Run

1. Decide each entry; write the decision into the "Owner decision" column of
   `docs/spec/open-questions.md` (the `docs/` change is in scope for this task).
2. `grep -nE '\|  \|$' docs/spec/open-questions.md` to confirm no empty decision cell remains.

## Paste back

- The two decisions as written back:
- The `grep` output (expected empty):

## Pass conditions

- Every entry in `docs/spec/open-questions.md` has an owner decision.

## Result

- Date decided:
- Outcome:
- Notes:
