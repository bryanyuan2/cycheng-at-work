# Comment and like backup

Status: **template, not run**. Runbook step 28 in [README.md](README.md).

Covers: nfr.md "Backup": comment and like data (GitHub Discussions) is exported regularly through the
GitHub API.

Record one of the two options below.

## Option A: one export through the GitHub API

The export holds visitors' GitHub logins and comment text: keep the file outside the repo.

```sh
gh api graphql --paginate -F owner=<user> -F name=<repo> -f query='
query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    discussions(first: 50, after: $endCursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title createdAt locked
        reactionGroups { content reactors { totalCount } }
        comments(first: 100) { totalCount nodes { author { login } createdAt body
          reactionGroups { content reactors { totalCount } } } }
      }
    }
  }
}' > <outside-repo>/discussions-<date>.json
shasum -a 256 <outside-repo>/discussions-<date>.json
```

Paste back: export date, number of discussions, total comment count, the file name and SHA-256 (not
the content, not the location).

## Option B: scheduled for later

Paste back: the reason, the planned date or trigger, and where the reminder lives.

## Pass conditions

- Either one export was made and recorded (option A), or the scheduling note is written with a reason
  (option B).

## Result

- Option chosen:
- Date:
- Notes:
