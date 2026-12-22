# AWS configuration templates

Templates for the gallery bucket (FR-6). They hold placeholders only: no bucket name, account id or key.
Applying them to the real bucket is part of `w5-verify`.

- `bucket-policy.template.json`: the bucket policy. Replace `${BUCKET}` with the bucket name and
  `${DISTRIBUTION_ARN}` with the CloudFront distribution ARN. Only CloudFront (through Origin Access
  Control) may read, and only the public prefixes `thumb/`, `medium/`, `large/` and `downloads/`;
  `originals/` is never granted.
- `public-access-block.json`: Block Public Access settings, all on, for both the bucket
  (`aws s3api put-public-access-block`) and the account (`aws s3control put-public-access-block`).

The upload command writes originals without any ACL, so they stay private. Resized images are
written with `Cache-Control: public, max-age=31536000, immutable`.

## IAM permissions for the CLI credentials

`iam-policy.template.json` is the identity policy for the credentials that `npm run upload`,
`npm run sync` and `npm run sync-downloads` use. Replace `${BUCKET}` with the bucket name and attach
it to that IAM user or role before the first real run (part of `w5-verify`).

| Permission | Resource | Used by |
| --- | --- | --- |
| `s3:ListBucket` | the bucket | upload (existing originals), sync (full comparison of `downloads/`), and every `HeadObject` |
| `s3:GetObject` | the five gallery prefixes | `HeadObject` checks and the `CopyObject` source in `originals/` |
| `s3:PutObject` | the five gallery prefixes | upload (originals and resized images) and the `CopyObject` target in `downloads/` |
| `s3:DeleteObject` | the five gallery prefixes | sync deletes a removed photo's original, resized images and download copy |

`s3:ListBucket` is required, not optional. Sync checks every key of a changed photo with
`HeadObject` before copying or deleting it. Without `s3:ListBucket`, S3 answers a missing key with
403 instead of 404, so sync stops with an access error (it deletes nothing). The policy grants no
`s3:*`, no `*` resource and no bucket-level write, so these credentials cannot change the bucket
policy or Block Public Access.
