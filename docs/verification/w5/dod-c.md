# Definition of Done C checklist

Status: **template, not run**. Runbook step 34 in [README.md](README.md).

Each item of `docs/spec/definition-of-done.md` section C ("Overall launch, the condition for
cancelling Flickr"), with the record that proves it. Tick an item only when its linked record holds a
passing result.

| # | Item | Record | Passed |
| --- | --- | --- | --- |
| 1 | Every P0 acceptance criterion passes; P1 items are done or explicitly scheduled for a later version | [p0-p1-status.md](p0-p1-status.md) | |
| 2 | The 50-photo test batch and the full upload (about 2000 photos) have each been run once, with recorded results | [batch-50.md](batch-50.md), [full-upload.md](full-upload.md) | |
| 3a | Local originals have a separate backup | [two-copies.md](two-copies.md) | |
| 3b | 50 photos sampled on the new site have dates taken, places and shooting summaries that match the originals' EXIF | [exif-comparison.md](exif-comparison.md) | |
| 4 | Originals are kept in at least two copies (S3 and the owner's local backup) | [two-copies.md](two-copies.md), [restore-drill.md](restore-drill.md) | |
| 5a | AWS Budgets alerts are enabled and their notification tested | [done-criteria.md](done-criteria.md#ac-63-aws-budgets-alert) | |
| 5b | No credentials in the repo or its history | [secret-scan.md](secret-scan.md) | |
| 6 | The README describes the daily workflow, environment setup and restore steps | [readme-update.md](readme-update.md), root `README.md` | |
| 7a | Every open question is resolved | [open-questions.md](open-questions.md) | |
| 7b | The English locale file has been reviewed | [locale-review.md](locale-review.md) | |

Also required for M5 (`definition-of-done.md` section B):

| Item | Record | Passed |
| --- | --- | --- |
| The real-environment and manual verification checklist all pass | [done-criteria.md](done-criteria.md) | |
| A drill of restoring originals from the local backup to S3 and comparing MD5s has been done | [restore-drill.md](restore-drill.md) | |
| Non-functional requirements pass | [nfr.md](nfr.md) | |
| Comment and like data on the backup list | [comment-backup.md](comment-backup.md) | |

## Pass conditions

- Every row above is ticked, each backed by its record's passing result.

## Result

- Date completed:
- Outcome:
- Notes:
