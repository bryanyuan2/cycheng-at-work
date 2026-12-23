# Secret scan of the repo and its history

Status: **run 1 done 2026-12-23 (pass); run 2 pending**. Runbook steps 12 and 29 in [README.md](README.md).

Covers: AC-6.4 and AC-6.8 on the real repository, DoD C "no credentials in the repo or its history",
DoD A "no AWS keys, absolute local paths or precise home coordinates".

Run it twice: before the first push of data (step 12) and over the final history (step 29).

## Run

At the repo root, after `git fetch --all`:

```sh
# Write the full history once, outside the repo, then count each pattern over it
out=$(mktemp -d); git log -p --all > "$out/history.txt"

# AWS access key ids, secret keys, session tokens, GitHub tokens, private keys
grep -cE 'AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}' "$out/history.txt"
grep -ciE 'aws_secret_access_key|aws_session_token|secretaccesskey' "$out/history.txt"
grep -E '(^|[^A-Za-z0-9/+=])[A-Za-z0-9/+=]{40}([^A-Za-z0-9/+=]|$)' "$out/history.txt" | grep -viE 'sha|integrity|[0-9a-f]{40}' > "$out/base64.txt"; wc -l < "$out/base64.txt"
grep -cE 'gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,}' "$out/history.txt"
grep -cE -- '-----BEGIN [A-Z ]*PRIVATE KEY-----' "$out/history.txt"

# Absolute home paths, the bucket name, the account id, the CloudFront domain
grep -cE '/Users/[^/ <]+|/home/[^/ <]+|C:\\\\Users' "$out/history.txt"
grep -cF '<bucket>' "$out/history.txt"            # the real bucket name, typed locally only
grep -cF '<account-id>' "$out/history.txt"        # the real 12-digit account id, typed locally only
grep -cF '<distribution-domain>' "$out/history.txt"   # the real CloudFront domain, typed locally only

# For every count that is not 0, read the hits with their commits (replace -c by -n, or open
# "$out/base64.txt"), and explain each one below. Delete "$out" afterwards.

# Ignored files never tracked (AC-6.8)
git ls-files | grep -E '(^|/)(\.env|\.cache/|data/\.backup/)|\.pem$' ; echo "tracked secrets: $?"
```

For the bucket name, account id and CloudFront domain, type the real values locally; never paste them
into this record. The history file holds the whole diff history: keep it outside the repo and delete it
afterwards.

## Paste back

Run 1 scanned `git log -p --all` plus the new, not yet committed `data/` files (66,581 lines).

| Pattern | Hits | Explanation of each hit |
| --- | --- | --- |
| AWS access key id | 0 | |
| AWS secret or session token names | 6 | All are scan patterns or comments: this record's commands (2, in two commits of this file), the earlier runbook form of them (2), the `.env` comment in the runbook (`# or AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY`), a regular expression in a cli test and one in `scripts/wave-check.mjs`. No key values. |
| 40-character base64 strings | 45 | All are file paths in diff headers that happen to be 40 characters long (for example `a/packages/admin/ui/components/FilterBar` before `.tsx`). |
| GitHub tokens | 0 | |
| Private keys | 0 | |
| Absolute home paths | 3 | All are this record's own regular expression (`/Users/[^/ <]+`), in its current and earlier forms. |
| Real bucket name | 0 | |
| Real account id | 0 | |
| Real CloudFront domain | n/a | No distribution exists yet; checked again in run 2. The Identity Center portal id was also searched: 0 hits. |
| Tracked `.env`, `.cache/`, `data/.backup/`, `*.pem` (`git ls-files`) | none | `grep` exit status 1. |

Hits is the count from the command above. Expected explained hits: documentation and tests that
mention the patterns themselves (for example a test fixture with a fake key or this record's regular
expressions). Write the commit and file of each. For the 40-character base64 pattern, a long list of
hits of one kind (for example lock-file hashes) can be explained once as a group.

## Pass conditions

- Zero hits, or every hit explained as not a real credential, path or identifier.
- `git ls-files` lists none of the ignored paths (exit status 1 from the last `grep`).

## Result

- Run 1 (before the first data push), date and outcome: 2026-12-23, pass (every hit explained above).
- Run 2 (final history), date and outcome:
- Notes:
