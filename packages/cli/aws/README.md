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
