#!/usr/bin/env bash
# Creates an isolated git worktree and branch for one task file.
# Usage: scripts/wave-worktree.sh w2-cli
set -euo pipefail
task="${1:?usage: wave-worktree.sh <task-name, e.g. w2-cli>}"
test -f "docs/tasks/${task}.md" || { echo "no such task file: docs/tasks/${task}.md" >&2; exit 1; }
root="$(git rev-parse --show-toplevel)"
dir="$(dirname "$root")/$(basename "$root")-${task}"
git worktree add "$dir" -b "task/${task}"
# merge driver for locales/*.json (see .gitattributes); repo-local config, shared by all worktrees
git config merge.locale-json.driver "node scripts/locale-key.mjs merge %O %A %B"
echo "worktree: $dir (branch task/${task})"
echo "after review: push the branch, open a PR to main and merge it on GitHub once CI is green; then: git worktree remove \"$dir\""
