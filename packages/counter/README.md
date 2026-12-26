# Counter service

A small Cloudflare Worker with a D1 database that counts how many people have seen each photo. The contract and the limits are in `docs/spec/fr-16-view-count.md`. The gallery works without it: when the service is not deployed or does not answer, the photo page shows no count.

New photos need no step here. The first count of a photo checks the published `data/index.json` and creates the record.

Run every command below in `packages/counter`. Wrangler, Cloudflare's command-line tool, is run with `npx` and is not a dependency of this repo.

## First deployment

1. Create a free Cloudflare account at <https://dash.cloudflare.com/sign-up>, then sign in from the terminal: `npx wrangler login`.
2. Create the database: `npx wrangler d1 create cycheng-at-work-counter`. If the command offers to change `wrangler.jsonc`, decline.
3. Put the `database_id` it prints into `wrangler.jsonc`, in place of the id there, and commit that through a PR. The id is not a secret: it is of no use without your Cloudflare sign-in.
4. Create the table: `npx wrangler d1 migrations apply DB --remote`.
5. Deploy: `npx wrangler deploy`. The first time, it asks you to choose a `workers.dev` name. It prints the service's address, `https://gallery-counter.<name>.workers.dev`.
6. Check it with any photo id from the address of a photo page. The answer is `{"people":0}`, and nothing is counted:

   ```sh
   curl -H "Origin: https://bryanyuan2.github.io" https://gallery-counter.<name>.workers.dev/<photo id>
   ```

7. In the GitHub repository, under Settings > Secrets and variables > Actions > Variables, add `VITE_COUNTER_URL` with the address and no trailing slash. Then run the deploy workflow again, because the site reads the variable when it is built.

If the gallery moves to another address, change `SITE_ORIGIN` and `INDEX_URL` in `wrangler.jsonc` and deploy again.

## Later deployments

Merging to `main` does not deploy the service. After a change in this package is merged, run `npx wrangler d1 migrations apply DB --remote` if `migrations/` has a new file, then `npx wrangler deploy`.

## Export the counts

The workflow `.github/workflows/stats.yml` exports the counts every day at 00:17 in Taipei to the branch `stats`, then deploys the site, whose page `/stats` shows them (`docs/spec/fr-17-stats-page.md`). The branch is also the backup of the counts. Never merge it into `main` and never delete it.

Set it up once:

1. In the Cloudflare dashboard, open My Profile > API Tokens > Create Token > Create Custom Token. Give it one permission, Account > D1 > Read, and under Account Resources include only your account. The token can read the databases of the account and change nothing.
2. Find the account id with `npx wrangler whoami`.
3. In the GitHub repository, under Settings > Secrets and variables > Actions > Secrets, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Both are secrets because anyone can read the logs of a public repository, and the logs show variables.
4. Under Actions > Stats, choose "Run workflow" for `main`. The first run creates the branch `stats` and puts everything counted so far on its own day.

If the token has an end date, the run fails after it; create a new token and replace the secret. GitHub switches the schedule off after 60 days without activity in the repository; the Stats page under Actions then has a button to switch it on again.

For a full copy of the database outside the repo:

```sh
npx wrangler d1 export DB --remote --output <backup folder>/gallery-counter.sql
```

## Restore the counts

While the database holds fewer than half of the photos of the last export, the daily export fails and leaves the branch `stats` as it is, so the backup stays. After the database is lost, create it again (First deployment, steps 2 to 5), then take the counts from the branch `stats`. A photo that has been counted again since then keeps the larger number:

```sh
git fetch origin stats
git show FETCH_HEAD:counts.json | node -e 'const { people } = JSON.parse(require("node:fs").readFileSync(0, "utf8")); for (const [id, n] of Object.entries(people)) console.log(`INSERT INTO photo (id, people) VALUES (\x27${id}\x27, ${n}) ON CONFLICT(id) DO UPDATE SET people = max(people, excluded.people);`)' > restore.sql
npx wrangler d1 execute DB --remote --file restore.sql
```

Delete `restore.sql` afterwards.

## Correct a count

```sh
npx wrangler d1 execute DB --remote --command "UPDATE photo SET people = 120 WHERE id = '<photo id>'"
```

To remove the record of a deleted photo, use `DELETE FROM photo WHERE id = '<photo id>'`.

## Try it locally

```sh
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```

This uses a local database in `.wrangler/` and no Cloudflare account. Requests need the `Origin` header, as in the `curl` command above.

## Settings

| Setting in `wrangler.jsonc` | Meaning |
| --- | --- |
| `SITE_ORIGIN` | The only origin the service answers |
| `INDEX_URL` | The published list of photos, read when a photo has no record yet |
| `ratelimits` | At most 300 counts a minute from one address; loose, because many visitors can share an address |
| `observability` | Off, so Cloudflare keeps no log of the requests |
