#!/usr/bin/env bash
# Creates an isolated git worktree and branch for one task file.
# Usage: scripts/wave-worktree.sh w2-cli
set -euo pipefail
task="${1:?usage: wave-worktree.sh <task-name, e.g. w2-cli>}"
test -f "docs/tasks/${task}.md" || { echo "no such task file: docs/tasks/${task}.md" >&2; exit 1; }
root="$(git rev-parse --show-toplevel)"
dir="$(dirname "$root")/$(basename "$root")-${task}"
git worktree add "$dir" -b "task/${task}"
echo "worktree: $dir (branch task/${task})"
echo "merge after review: git merge --no-ff task/${task}; then: git worktree remove \"$dir\""
