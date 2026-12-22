# Restore drill

Status: **template, not run**. Runbook step 27 in [README.md](README.md).

Covers: M5 "a drill of restoring originals from the local backup to S3 and comparing MD5s has been
done"; the restore steps in the root `README.md`.

## Credentials

The CLI policy (`packages/cli/aws/iam-policy.template.json`) grants only the five gallery prefixes,
not `restore-drill/`. Run this drill with `<admin-profile>` (or add a temporary statement for
`arn:aws:s3:::<bucket>/restore-drill/*` and remove it afterwards; record which).

## Procedure

1. Pick 10 photos from `data/ledger.jsonl` whose latest line has status `done` (the ledger is
   append-only and the last line of each MD5 wins), at least one over 8 MB:

   ```sh
   node -e 'const fs=require("fs");const L=new Map();for(const l of fs.readFileSync("data/ledger.jsonl","utf8").split("\n").filter(Boolean)){const e=JSON.parse(l);L.set(e.md5,e)}const e=[...L.values()].filter(x=>x.status==="done");const big=e.filter(x=>x.bytes>8388608).slice(0,1);const rest=e.filter(x=>!big.includes(x)).sort(()=>Math.random()-0.5).slice(0,10-big.length);for(const x of [...big,...rest])console.log(x.md5,x.bytes,x.file)'
   ```

   The `file` column is used only locally to find the file in `<backup>`; it is not pasted back.
2. Copy each original from the local backup to a scratch prefix:

   ```sh
   aws s3 cp "<backup>/<file>" "s3://<bucket>/restore-drill/<file>" --profile <admin-profile>
   ```

3. Download each copy to a temp directory and compute its MD5 (never use the S3 ETag: multipart
   uploads have ETags that are not MD5s):

   ```sh
   tmp=$(mktemp -d)
   aws s3 cp s3://<bucket>/restore-drill/ "$tmp/" --recursive --profile <admin-profile>
   for f in "$tmp"/*; do md5 -q "$f"; done        # or: md5sum "$tmp"/*
   ```

4. Compare each MD5 with the ledger MD5 of that photo.
5. Delete the scratch prefix and show it is empty:

   ```sh
   aws s3 rm --recursive s3://<bucket>/restore-drill/ --profile <admin-profile>
   aws s3 ls s3://<bucket>/restore-drill/ --profile <admin-profile> | wc -l
   ```

## Paste back

| # | Photo id (ledger md5) | Bytes | MD5 after round trip | Match |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |
| 8 | | | | |
| 9 | | | | |
| 10 | | | | |

- Credentials used (admin profile or temporary statement):
- Object count under `restore-drill/` after step 5:

## Pass conditions

- 10 photos, at least one over 8 MB (more than 8,388,608 bytes, so it is over 8 MB in either unit).
- Every MD5 after the round trip equals the ledger MD5.
- `restore-drill/` is empty after step 5 (count 0).

## Result

- Date run:
- Outcome:
- Notes:
