# Counter service

A small AWS Lambda function with a DynamoDB table that counts how many people have seen each photo. The contract and the limits are in `docs/spec/fr-16-view-count.md`. The gallery works without it: when the service is not deployed or does not answer, the photo page shows no count.

New photos need no step here. The first count of a photo checks the published `data/index.json` and creates the record.

`template.json` describes everything the service has in AWS, as one CloudFormation stack named `gallery-counter`: the function, its public address, the table, a log and the function's role.

## First deployment

You need the AWS CLI, signed in with `<admin-profile>`; the profile the upload uses may not create these resources. `<region>` is the region of the photo bucket. Run the commands at the root of the repo.

1. Sign in, and choose the profile and the region for the commands below:

   ```sh
   aws sso login --profile <admin-profile>
   export AWS_PROFILE=<admin-profile> AWS_REGION=<region>
   ```

2. Deploy. This takes a minute or two, and ends with a line `VITE_COUNTER_URL=https://<id>.lambda-url.<region>.on.aws`:

   ```sh
   npm run deploy -w @gallery/counter
   ```

3. Check it with any photo id from the address of a photo page. The answer is `{"people":0}`, and nothing is counted:

   ```sh
   curl -H "Origin: https://bryanyuan2.github.io" https://<id>.lambda-url.<region>.on.aws/<photo id>
   ```

4. Copy the counts of the earlier Cloudflare service, if it was in use; see "Move from Cloudflare".
5. In the GitHub repository, under Settings > Secrets and variables > Actions > Variables, set `VITE_COUNTER_URL` to the address from step 2, with no trailing slash. Then run the deploy workflow again, because the site reads the variable when it is built.

If the gallery moves to another address, change `SITE_ORIGIN` and `INDEX_URL` in `template.json` and deploy again.

## Move from Cloudflare

Do this after step 3 and before step 5, while the site still uses the old service:

```sh
npm run import -w @gallery/counter -- https://gallery-counter.<name>.workers.dev
```

It reads the count of every published photo from the old service and writes those above 0 to the table. A photo that already has a record in the table is left alone, so the command can be run again after an error. Views between this step and the new deployment of the site are counted only by the old service; do the two steps one right after the other. A visitor who was counted before is not counted again.

Once the photo page shows the right numbers from the new address, the old service can go. This cannot be undone: `npx wrangler delete --name gallery-counter`, then `npx wrangler d1 delete cycheng-at-work-counter`.

## Later deployments

Merging to `main` does not deploy the service. After a change in this package is merged, run steps 1 and 2 again. The address and the counts stay the same.

## Export the counts

The counts are not in git. Export them together with the comment backup, to a place outside the repo:

```sh
aws dynamodb scan --table-name gallery-counter --output json > <backup folder>/gallery-counter.json
```

## Correct a count

```sh
aws dynamodb put-item --table-name gallery-counter --item '{"id":{"S":"<photo id>"},"people":{"N":"120"}}'
```

To remove the record of a deleted photo:

```sh
aws dynamodb delete-item --table-name gallery-counter --key '{"id":{"S":"<photo id>"}}'
```

## Stop the service

Remove `VITE_COUNTER_URL` in GitHub and deploy the site again, then run `aws cloudformation delete-stack --stack-name gallery-counter`. The table with the counts stays; delete it in the DynamoDB console if you no longer want it. A new deployment is refused while that table exists.

## Settings

| Setting in `template.json` | Meaning |
| --- | --- |
| `SITE_ORIGIN` | The only origin the service answers |
| `INDEX_URL` | The published list of photos, read when a photo has no record yet |
| `MaxConcurrency` | Copies of the function that may run at once; `scripts/deploy.mjs` sets 5, or 0 (no limit of its own) when the account's quota is too small to reserve from |
| `OnDemandThroughput` | At most 20 reads and 20 writes a second, so a flood of requests cannot run up a bill |
| `RetentionInDays` | Days the log is kept; it holds start and end lines and errors, no address of a visitor |

The rate limit, 300 counts a minute from one address, is `LIMIT_PER_MINUTE` in `src/index.ts`.
