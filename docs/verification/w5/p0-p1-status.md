# P0 and P1 status

Status: **template, not run**. Runbook step 30 in [README.md](README.md).

Covers: DoD C "every P0 acceptance criterion passes; P1 items are done or explicitly scheduled for a
later version".

## Run

After every other W5 record holds its result:

1. For each real-aws or manual AC that passed, set its status in `docs/tasks/ac-status.md` with
   `node scripts/set-ac-status.mjs --set AC-x.y=manual-pass` (repeatable; `--dry-run` first), and
   cite the record in this file.
2. List every AC still `todo`:

   ```sh
   grep -nE '\| todo \|' docs/tasks/ac-status.md
   ```

3. `npm run check:ac -- --wave 5` on `main` after the merge.

## Paste back

P0 ACs not yet `auto-pass` or `manual-pass` (expected: none, or each with its record here):

| AC | FR | Status | Record |
| --- | --- | --- | --- |
| | | | |

P1 items (FR-8.2, FR-9, FR-11, AC-8.12, AC-8.30 to 8.32, AC-14.10 and any other P1 AC):

| Item | Done or scheduled | Reason when scheduled |
| --- | --- | --- |
| | | |

- `check:ac --wave 5` result:

## Pass conditions

- Every P0 AC is `auto-pass`, `manual-pass` (or `waived` with the owner's reason), or has its passing record under `docs/verification/w5/`.
- Every P1 item is done, or scheduled for a named later version with a reason.

## Result

- Date checked:
- Outcome:
- Notes:
