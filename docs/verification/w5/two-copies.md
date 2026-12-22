# Two copies of the originals

Status: **template, not run**. Runbook step 26 in [README.md](README.md).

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
| S3 `originals/` | `s3://<bucket>/originals/`, storage class: | | |
| Local backup | for example "external SSD, separate from the upload source" | | |

- Ledger `done` count:
- Storage class counts of `originals/`:

## Pass conditions

- The `originals/` object count equals the ledger `done` count, and every object is `GLACIER_IR` (FR-6).
- The local backup is separate from `<source>` and holds at least every uploaded original (file count
  at least the ledger `done` count).

## Result

- Date checked:
- Outcome:
- Notes:
