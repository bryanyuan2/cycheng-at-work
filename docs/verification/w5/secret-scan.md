# Secret scan of the repo and its history

Status: **template, not run**. Runbook steps 12 and 29 in [README.md](README.md).

Covers: AC-6.4 and AC-6.8 on the real repository, DoD C "no credentials in the repo or its history",
DoD A "no AWS keys, absolute local paths or precise home coordinates".

Run it twice: before the first push of data (step 12) and over the final history (step 29).

## Run

At the repo root, after `git fetch --all`:

```sh
# AWS access key ids, secret keys, session tokens, GitHub tokens, private keys
git log -p --all | grep -nE 'AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}' | head
git log -p --all | grep -niE 'aws_secret_access_key|aws_session_token|secretaccesskey' | head
git log -p --all | grep -nE '(^|[^A-Za-z0-9/+=])[A-Za-z0-9/+=]{40}([^A-Za-z0-9/+=]|$)' | grep -viE 'sha|integrity|[0-9a-f]{40}' | head
git log -p --all | grep -nE 'gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,}' | head
git log -p --all | grep -nE -- '-----BEGIN [A-Z ]*PRIVATE KEY-----' | head

# Absolute home paths, the bucket name, the account id, the CloudFront domain
git log -p --all | grep -nE '/Users/[^/ <]+|/home/[^/ <]+|C:\\\\Users' | head
git log -p --all | grep -nF '<bucket>' | head            # the real bucket name, typed locally only
git log -p --all | grep -nF '<account-id>' | head        # the real 12-digit account id, typed locally only

# Ignored files never tracked (AC-6.8)
git ls-files | grep -E '(^|/)(\.env|\.cache/|data/\.backup/)|\.pem$' ; echo "tracked secrets: $?"
```

For the bucket name and account id, type the real values locally; never paste them into this record.

## Paste back

| Pattern | Hits | Explanation of each hit |
| --- | --- | --- |
| AWS access key id | | |
| AWS secret or session token names | | |
| 40-character base64 strings | | |
| GitHub tokens | | |
| Private keys | | |
| Absolute home paths | | |
| Real bucket name | | |
| Real account id | | |
| Tracked `.env`, `.cache/`, `data/.backup/`, `*.pem` (`git ls-files`) | | |

Expected explained hits: documentation and tests that mention the patterns themselves (for example a
test fixture with a fake key or this record's regular expressions). Write the commit and file of each.

## Pass conditions

- Zero hits, or every hit explained as not a real credential, path or identifier.
- `git ls-files` lists none of the ignored paths (exit status 1 from the last `grep`).

## Result

- Run 1 (before the first data push), date and outcome:
- Run 2 (final history), date and outcome:
- Notes:
