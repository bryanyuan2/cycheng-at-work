# Two copies of the originals

Status: **in progress**: the S3 copy is checked (2026-12-24); the local backup is skipped for now by the owner. Runbook step 26 in [README.md](README.md).

Covers: nfr.md "Backup" and DoD C "originals are kept in at least two copies (S3 and the owner's local
backup)" and "local originals have a separate backup".

## Run

```sh
# S3 copy
aws s3 ls s3://<bucket>/originals/ --recursive --summarize --profile <cli-profile> | tail -n 2
aws s3api list-objects-v2 --bucket <bucket> --prefix originals/ --profile <cli-profile> \
  --query 'Contents[].StorageClass' --output text | tr '\t' '\n' | sort | uniq -c

# Ledger: MD5s whose latest line is done (the ledger is append-only; the last line of each MD5 wins)
node -e 'const fs=require("fs");const L=new Map();for(const l of fs.readFileSync("data/ledger.jsonl","utf8").split("\n").filter(Boolean)){const e=JSON.parse(l);L.set(e.md5,e)}console.log([...L.values()].filter(x=>x.status==="done").length)'

# Local backup (describe its location without the absolute path)
find <backup> -type f ! -name '.*' | wc -l
du -sh <backup>
```

## Paste back

| Copy | Location (no absolute path) | Files | Total size |
| --- | --- | --- | --- |
| S3 `originals/` | `s3://<bucket>/originals/`, storage class: `GLACIER_IR` | 2155 | 5821108201 bytes (5.82 GB) |
| Local backup | not yet made (skipped for now by the owner) | | |

- Ledger `done` count: 2155
- Storage class counts of `originals/`: `2155 GLACIER_IR`

## Pass conditions

- The `originals/` object count equals the ledger `done` count, and every object is `GLACIER_IR` (FR-6).
- The local backup is separate from `<source>` and holds at least every uploaded original (file count
  at least the ledger `done` count).

## Result

- Date checked: 2026-12-24.
- Outcome: S3 part **pass** (2155 objects = ledger done, all `GLACIER_IR`). Local backup **open**.
- Notes: the owner chose to skip the local backup for now. Until it exists, the only copies are the
  upload source folder and S3, and the restore drill (step 27) also waits for it.
