# Comment and like backup

Status: **pass** (option A, 2026-12-24). Runbook step 28 in [README.md](README.md).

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

`--paginate` writes one JSON object per page of discussions, one after the other, not one document.
The inner `comments(first: 100)` is not paginated: a discussion with more than 100 comments is cut
off, so check that every `comments.totalCount` is at most 100 (or export that discussion separately).

Paste back: export date, number of discussions, total comment count, the file name and SHA-256 (not
the content, not the location).

## Option B: scheduled for later

Paste back: the reason, the planned date or trigger, and where the reminder lives.

## Pass conditions

- Either one export was made and recorded (option A), or the scheduling note is written with a reason
  (option B).

## Result

- Option chosen: A (one export through the GitHub API).
- Date: 2026-12-24.
- Notes: the export holds 0 discussions and 0 comments, because no visitor has commented yet (the
  AC-11.1 Giscus test of runbook step 22 has not been run), so no discussion has over 100
  comments. File `discussions-2026-12-24.json`, SHA-256
  `723d7a5260ae917dea554f93df4a22fc442e69091e9deafc3e9af1c7bcda2f70`, kept outside the repo. The
  query works and returns the expected shape; once comments exist, the same command makes a backup
  with content.
