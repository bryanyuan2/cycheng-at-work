# P0 and P1 status

Status: **template, not run**. Runbook step 30 in [README.md](README.md).

Covers: DoD C "every P0 acceptance criterion passes; P1 items are done or explicitly scheduled for a
later version".

## Run

After every other W5 record holds its result:

1. For each real-aws or manual AC that passed, write its proposed status (`manual-pass`, or `waived`
   with the owner's reason) and its record in the tables below. Do not edit
   `docs/tasks/ac-status.md` here: `/wave-close 5` applies the statuses with
   `node scripts/set-ac-status.mjs` on its `docs/w5-status` branch.
2. List every AC still `todo` in the table, to compare with step 1:

   ```sh
   grep -nE '\| todo \|' docs/tasks/ac-status.md
   ```

3. `npm run check:ac -- --wave 5` on `main` after the merge (it checks test ownership, not statuses).

## Paste back

P0 ACs not yet `auto-pass` in `ac-status.md`, with the status proposed for `/wave-close 5`:

| AC | FR | Proposed status | Record |
| --- | --- | --- | --- |
| | | | |

P1 items (FR-8.2, FR-9, FR-11, AC-8.12, AC-8.30 to 8.32, AC-14.10 and any other P1 AC):

| Item | Done or scheduled | Reason when scheduled |
| --- | --- | --- |
| | | |

- `check:ac --wave 5` result:

## Pass conditions

- Every P0 AC is `auto-pass`, or has a proposed `manual-pass` (or `waived` with the owner's reason)
  backed by its passing record under `docs/verification/w5/`.
- Every P1 item is done, or scheduled for a named later version with a reason.

## Result

- Date checked:
- Outcome:
- Notes:
